variable "region" {
  description = "AWS region for the Terraform remote-state bucket."
  type        = string
  default     = "eu-central-1"
}

variable "state_bucket_name" {
  description = "Globally unique S3 bucket name for OpsInsight Terraform state."
  type        = string
}
