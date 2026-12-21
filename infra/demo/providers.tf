provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = "opsinsight"
      Environment = "demo"
      ManagedBy   = "terraform"
    }
  }
}
