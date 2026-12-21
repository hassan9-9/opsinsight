terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    # Configure via `terraform init -backend-config=...` or a backend.hcl (gitignored).
    # bucket       = "opsinsight-tfstate-..."
    # key          = "demo/terraform.tfstate"
    # region       = "ap-south-1"
    # use_lockfile = true
    # encrypt      = true
  }
}
