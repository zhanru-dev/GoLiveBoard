# The uptime check sees what users see, and its alarm reaches a person.

mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}" }
  }
  mock_resource "aws_sns_topic" {
    override_during = plan
    defaults        = { arn = "arn:aws:sns:eu-west-2:123456789012:goliveboard-test-uptime" }
  }
}

variables {
  name        = "goliveboard-test"
  site_domain = "goliveboard.example.com"
  alert_email = "alerts@example.com"
}

run "checks_the_public_readiness_endpoint_every_minute" {
  command = plan

  assert {
    condition     = strcontains(templatefile("${path.module}/check.mjs.tftpl", { url = local.url }), "const URL_TO_CHECK = \"https://goliveboard.example.com/api/v1/health/ready\";")
    error_message = "The check requests the public readiness endpoint over HTTPS."
  }
  assert {
    condition     = strcontains(file("${path.module}/check.mjs.tftpl"), "response.status !== 200") && strcontains(file("${path.module}/check.mjs.tftpl"), "redirect: \"manual\"")
    error_message = "Only a 200 passes: a redirect or a 503 from readiness is a failure."
  }
  assert {
    condition     = aws_cloudwatch_event_rule.every_minute.schedule_expression == "rate(1 minute)"
    error_message = "The check runs every minute."
  }
  assert {
    condition     = aws_lambda_function_event_invoke_config.check.maximum_retry_attempts == 0
    error_message = "A failed check is not retried: retries would count one failure several times."
  }
  assert {
    condition     = aws_lambda_permission.schedule.principal == "events.amazonaws.com"
    error_message = "Only the schedule invokes the check."
  }
}

run "the_alarm_fires_on_failing_or_missing_checks_and_emails_both_ways" {
  command = plan

  assert {
    condition = (
      aws_cloudwatch_metric_alarm.down.namespace == "AWS/Lambda" &&
      aws_cloudwatch_metric_alarm.down.metric_name == "Errors" &&
      aws_cloudwatch_metric_alarm.down.dimensions["FunctionName"] == "goliveboard-test-uptime-check" &&
      aws_cloudwatch_metric_alarm.down.statistic == "Sum" &&
      aws_cloudwatch_metric_alarm.down.comparison_operator == "GreaterThanOrEqualToThreshold" &&
      aws_cloudwatch_metric_alarm.down.threshold == 1
    )
    error_message = "Down means the check failed in a minute."
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.down.datapoints_to_alarm == aws_cloudwatch_metric_alarm.down.evaluation_periods && aws_cloudwatch_metric_alarm.down.evaluation_periods >= 2
    error_message = "Only consecutive failed minutes alarm: a deploy's restart fails one at most."
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.down.period * aws_cloudwatch_metric_alarm.down.evaluation_periods <= 300
    error_message = "Nobody should learn of an outage more than a few minutes late."
  }
  assert {
    condition     = aws_cloudwatch_metric_alarm.down.treat_missing_data == "breaching"
    error_message = "A check that did not run must count as down, never as fine."
  }
  assert {
    condition = (
      toset(aws_cloudwatch_metric_alarm.down.alarm_actions) == toset(["arn:aws:sns:eu-west-2:123456789012:goliveboard-test-uptime"]) &&
      toset(aws_cloudwatch_metric_alarm.down.ok_actions) == toset(["arn:aws:sns:eu-west-2:123456789012:goliveboard-test-uptime"])
    )
    error_message = "The alarm emails when the site goes down and again when it is back."
  }
  assert {
    condition = (
      aws_sns_topic_subscription.email.protocol == "email" &&
      aws_sns_topic_subscription.email.endpoint == "alerts@example.com"
    )
    error_message = "The alerts go to the alert address."
  }
}
