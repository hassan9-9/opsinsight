variable "region" {
  description = "AWS region for all demo resources. ADR-0033 default is eu-central-1; Hassan uses ap-south-1."
  type        = string
  default     = "eu-central-1"
}

variable "api_domain_name" {
  description = "Public hostname for the API (ACM certificate + optional Route 53 alias)."
  type        = string
}

variable "route53_zone_id" {
  description = "Optional public hosted zone ID. When set, ACM DNS validation and the API alias are created."
  type        = string
  default     = ""
}

variable "web_origin" {
  description = "CORS_ORIGIN for the API: the production web origin (https://app.opsier.com in the demo)."
  type        = string
  default     = "http://localhost:3000"
}

variable "web_domain_name" {
  description = "Production web hostname served by Vercel. A Route 53 CNAME is created when route53_zone_id is set."
  type        = string
  default     = "app.opsier.com"
}

variable "web_cname_target" {
  description = "CNAME target Vercel shows for web_domain_name (Project > Settings > Domains). Generic value: cname.vercel-dns.com."
  type        = string
  default     = "cname.vercel-dns.com"
}

variable "image_tag" {
  description = "Initial container image tag referenced by the first task definition revision (immutable ECR tags)."
  type        = string
  default     = "placeholder"
}

variable "api_cpu" {
  type    = number
  default = 512
}

variable "api_memory" {
  type    = number
  default = 1024
}

variable "worker_cpu" {
  type    = number
  default = 256
}

variable "worker_memory" {
  type    = number
  default = 512
}

variable "api_desired_count" {
  type    = number
  default = 1
}

variable "worker_desired_count" {
  description = "Worker desired count. 0 is allowed to pause report processing."
  type        = number
  default     = 1
}

variable "gitlab_project_path" {
  description = "GitLab project path for OIDC trust (namespace/project)."
  type        = string
  default     = "hassan.abunaser10/opsinsight"
}

variable "gitlab_project_id" {
  description = "GitLab project ID for OIDC trust."
  type        = string
  default     = "87315921"
}

variable "budget_limit_usd" {
  type    = number
  default = 100
}

variable "budget_email" {
  description = "Email for AWS Budgets alerts."
  type        = string
}

variable "ai_model" {
  type    = string
  default = "gpt-4o-mini"
}

variable "ai_provider" {
  type    = string
  default = "openai"
}

variable "ai_max_tool_calls" {
  type    = number
  default = 4
}

variable "ai_max_output_tokens" {
  type    = number
  default = 800
}

variable "ai_request_timeout_ms" {
  type    = number
  default = 30000
}

variable "ai_daily_request_cap" {
  description = "Lower than local default for a public demo."
  type        = number
  default     = 50
}

variable "ai_input_cost_per_mtok" {
  type    = number
  default = 0.15
}

variable "ai_output_cost_per_mtok" {
  type    = number
  default = 0.6
}

variable "chat_rate_limit_per_minute" {
  type    = number
  default = 20
}

variable "name_prefix" {
  description = "Resource name prefix."
  type        = string
  default     = "opsinsight"
}
