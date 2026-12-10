# The uptime check (docs/06, section 7). A small function requests the public
# readiness endpoint over HTTPS every minute and fails unless it answers 200
# within 10 seconds. After three failed minutes in a row (a deploy's restart
# takes seconds), a CloudWatch alarm emails the alert address, and emails
# again when the site is back. It sees what users see: the host, Caddy, the
# API and its dependencies; a 503 from readiness counts as down.
#
# Everything is in the environment's region: the organisation's policy
# allows no other, which rules out Route 53 health checks (their metrics
# exist in us-east-1 only). The price: an outage of the whole region would
# silence the check too.

locals {
  url      = "https://${var.site_domain}/api/v1/health/ready"
  function = "${var.name}-uptime-check"
}

data "archive_file" "check" {
  type        = "zip"
  output_path = "${path.module}/.build/check.zip"
  source {
    filename = "index.mjs"
    content  = templatefile("${path.module}/check.mjs.tftpl", { url = local.url })
  }
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "check" {
  name               = local.function
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

# Its own log group, and nothing else.
data "aws_iam_policy_document" "logs" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.check.arn}:*"]
  }
}

resource "aws_iam_role_policy" "logs" {
  name   = "logs"
  role   = aws_iam_role.check.id
  policy = data.aws_iam_policy_document.logs.json
}

resource "aws_cloudwatch_log_group" "check" {
  # checkov:skip=CKV_AWS_158: the log holds only "200" or the status the site answered; a customer-managed key adds cost, not protection.
  # checkov:skip=CKV_AWS_338: a week of checks is enough to see when an outage began; the alarm's history keeps the rest.
  name              = "/aws/lambda/${local.function}"
  retention_in_days = 7
}

resource "aws_lambda_function" "check" {
  # checkov:skip=CKV_AWS_116: no dead-letter queue: a failed check is the signal itself, counted by the alarm.
  # checkov:skip=CKV_AWS_117: outside the VPC on purpose: it checks the public URL, as users reach it, and a NAT gateway would cost far more than the check.
  # checkov:skip=CKV_AWS_115: reserved concurrency would come out of the account's minimum of 10 unreserved; the schedule runs one at a time anyway.
  # checkov:skip=CKV_AWS_272: the code is generated here from a template in this repository, and deployed by Terraform only.
  # checkov:skip=CKV_AWS_50: one HTTPS request per run: a trace would add nothing the log does not show.
  function_name    = local.function
  role             = aws_iam_role.check.arn
  runtime          = "nodejs22.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.check.output_path
  source_code_hash = data.archive_file.check.output_base64sha256
  memory_size      = 128
  timeout          = 15
  depends_on       = [aws_cloudwatch_log_group.check, aws_iam_role_policy.logs]
}

# A failed check is not retried: the next minute's run is the retry.
resource "aws_lambda_function_event_invoke_config" "check" {
  function_name          = aws_lambda_function.check.function_name
  maximum_retry_attempts = 0
}

resource "aws_cloudwatch_event_rule" "every_minute" {
  name                = local.function
  schedule_expression = "rate(1 minute)"
}

resource "aws_cloudwatch_event_target" "check" {
  rule = aws_cloudwatch_event_rule.every_minute.name
  arn  = aws_lambda_function.check.arn
}

resource "aws_lambda_permission" "schedule" {
  statement_id  = "AllowSchedule"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.check.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.every_minute.arn
}

resource "aws_sns_topic" "alerts" {
  # checkov:skip=CKV_AWS_26: CloudWatch cannot publish to a topic under the AWS-managed SNS key, and a customer-managed key adds cost, not protection: the alarm's message holds no secret.
  name              = "${var.name}-uptime"
  signature_version = 2
}

data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "alerts" {
  statement {
    sid       = "CloudWatchPublishes"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.alerts.arn]
    principals {
      type        = "Service"
      identifiers = ["cloudwatch.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_sns_topic_policy" "alerts" {
  arn    = aws_sns_topic.alerts.arn
  policy = data.aws_iam_policy_document.alerts.json
}

# AWS emails a confirmation link first: until it is clicked, no alert arrives.
resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_metric_alarm" "down" {
  alarm_name        = "${var.name}-site-down"
  alarm_description = "${local.url} has failed for 3 minutes in a row. Runbook: docs/runbooks/deploy-and-roll-back.md"
  namespace         = "AWS/Lambda"
  metric_name       = "Errors"
  dimensions        = { FunctionName = aws_lambda_function.check.function_name }
  statistic         = "Sum"
  period            = 60
  # Every one of three minutes failed: about 3 minutes from the first
  # failure to the email.
  evaluation_periods  = 3
  datapoints_to_alarm = 3
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1
  # No data means the check did not run: as bad as down.
  treat_missing_data = "breaching"
  alarm_actions      = [aws_sns_topic.alerts.arn]
  ok_actions         = [aws_sns_topic.alerts.arn]
}
