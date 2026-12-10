variable "name" {
  type = string
}

variable "site_domain" {
  description = "The public site, checked at https://<site_domain>/api/v1/health/ready."
  type        = string
}

variable "alert_email" {
  description = "Receives an email when the site goes down and when it is back."
  type        = string
}
