# SES for the site's email (docs/06, section 5): the domain identity with
# Easy DKIM, a MAIL FROM subdomain so SPF aligns for DMARC, and a
# configuration set that keeps reputation metrics and suppresses addresses
# that bounce or complain. Production access (leaving the SES sandbox) is a
# request to AWS, not Terraform: docs/runbooks and docs/07 say to make it a
# week ahead.

resource "aws_sesv2_configuration_set" "this" {
  configuration_set_name = var.name
  reputation_options {
    reputation_metrics_enabled = true
  }
  sending_options {
    sending_enabled = true
  }
  suppression_options {
    suppressed_reasons = ["BOUNCE", "COMPLAINT"]
  }
  delivery_options {
    tls_policy = "REQUIRE"
  }
}

resource "aws_sesv2_email_identity" "domain" {
  email_identity         = var.domain
  configuration_set_name = aws_sesv2_configuration_set.this.configuration_set_name
  dkim_signing_attributes {
    next_signing_key_length = "RSA_2048_BIT"
  }
}

resource "aws_sesv2_email_identity_mail_from_attributes" "domain" {
  email_identity         = aws_sesv2_email_identity.domain.email_identity
  mail_from_domain       = "${var.mail_from_subdomain}.${var.domain}"
  behavior_on_mx_failure = "REJECT_MESSAGE"
}

data "aws_region" "current" {}

data "aws_caller_identity" "current" {}

# What became of each email (FR-AD-7): the configuration set publishes
# SES's reports to this topic, and the site takes them at /api/v1/email-events,
# where each message's SNS signature and topic are checked. The site finds
# the topic by name: the configuration set's, with "-events"
# (apps/api/src/mail/domain/sns-message.ts), so no setting has to reach it
# before the subscription is confirmed.
resource "aws_sns_topic" "events" {
  # checkov:skip=CKV_AWS_26: SES cannot publish to a topic under the AWS-managed SNS key, and a customer-managed key adds cost, not protection: messages pass straight on over HTTPS.
  name              = "${aws_sesv2_configuration_set.this.configuration_set_name}-events"
  signature_version = 2
}

data "aws_iam_policy_document" "events" {
  statement {
    sid       = "SesPublishes"
    actions   = ["sns:Publish"]
    resources = [aws_sns_topic.events.arn]
    principals {
      type        = "Service"
      identifiers = ["ses.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceArn"
      values   = [aws_sesv2_configuration_set.this.arn]
    }
  }
}

resource "aws_sns_topic_policy" "events" {
  arn    = aws_sns_topic.events.arn
  policy = data.aws_iam_policy_document.events.json
}

resource "aws_sesv2_configuration_set_event_destination" "site" {
  configuration_set_name = aws_sesv2_configuration_set.this.configuration_set_name
  event_destination_name = "site"
  event_destination {
    enabled = true
    # What says whether an email arrived; not sends, opens or clicks.
    matching_event_types = [
      "DELIVERY",
      "DELIVERY_DELAY",
      "BOUNCE",
      "COMPLAINT",
      "REJECT",
      "RENDERING_FAILURE",
    ]
    sns_destination {
      topic_arn = aws_sns_topic.events.arn
    }
  }
  depends_on = [aws_sns_topic_policy.events]
}

resource "aws_sns_topic_subscription" "site" {
  topic_arn = aws_sns_topic.events.arn
  protocol  = "https"
  endpoint  = "https://${var.domain}/api/v1/email-events"
  # The site confirms the subscription itself, once it has checked that the
  # request is SNS's, for this topic: Terraform waits for that.
  endpoint_auto_confirms          = true
  confirmation_timeout_in_minutes = 5
  # A short outage of the site loses nothing: SNS tries again for an hour.
  delivery_policy = jsonencode({
    healthyRetryPolicy = {
      numRetries         = 20
      minDelayTarget     = 5
      maxDelayTarget     = 300
      numMaxDelayRetries = 10
      numNoDelayRetries  = 0
      numMinDelayRetries = 2
      backoffFunction    = "exponential"
    }
  })
}
