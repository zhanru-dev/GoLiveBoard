mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_region" {
    defaults = { region = "eu-west-2" }
  }
  mock_resource "aws_sesv2_email_identity" {
    defaults = { dkim_signing_attributes = [{ tokens = ["a", "b", "c"] }] }
  }
}

variables {
  name   = "goliveboard-test"
  domain = "goliveboard.example.com"
}

# The site finds the topic by this name and refuses any other
# (apps/api/src/mail/domain/sns-message.ts): the two must not drift.
run "ses_reports_go_to_the_site_through_a_topic_named_after_the_configuration_set" {
  command = plan

  assert {
    condition     = aws_sns_topic.events.name == "goliveboard-test-events"
    error_message = "The topic is the configuration set's name with -events, as the site expects."
  }
  assert {
    condition     = aws_sns_topic.events.signature_version == 2
    error_message = "Messages are signed with SHA-256: the site accepts nothing else."
  }
  assert {
    condition     = aws_sns_topic_subscription.site.protocol == "https" && aws_sns_topic_subscription.site.endpoint == "https://goliveboard.example.com/api/v1/email-events"
    error_message = "SNS posts to the site's email-events route, over HTTPS."
  }
  assert {
    condition     = aws_sns_topic_subscription.site.raw_message_delivery != true
    error_message = "Raw delivery would drop the signature the site checks."
  }
  assert {
    condition     = toset(aws_sesv2_configuration_set_event_destination.site.event_destination[0].matching_event_types) == toset(["DELIVERY", "DELIVERY_DELAY", "BOUNCE", "COMPLAINT", "REJECT", "RENDERING_FAILURE"])
    error_message = "Only what says whether an email arrived is published."
  }
}
