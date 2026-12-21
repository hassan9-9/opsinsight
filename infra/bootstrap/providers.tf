provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = "opsinsight"
      Environment = "bootstrap"
      ManagedBy   = "terraform"
    }
  }
}
