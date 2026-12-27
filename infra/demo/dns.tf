locals {
  create_route53 = var.route53_zone_id != ""
}

resource "aws_acm_certificate" "api" {
  domain_name       = var.api_domain_name
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }

  tags = {
    Name = "${var.name_prefix}-demo-api"
  }
}

resource "aws_route53_record" "acm_validation" {
  for_each = local.create_route53 ? {
    for dvo in aws_acm_certificate.api.domain_validation_options : dvo.domain_name => {
      name  = dvo.resource_record_name
      type  = dvo.resource_record_type
      value = dvo.resource_record_value
    }
  } : {}

  zone_id         = var.route53_zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 60
  records         = [each.value.value]
  allow_overwrite = true
}

resource "aws_acm_certificate_validation" "api" {
  certificate_arn = aws_acm_certificate.api.arn
  validation_record_fqdns = local.create_route53 ? [
    for record in aws_route53_record.acm_validation : record.fqdn
    ] : [
    for dvo in aws_acm_certificate.api.domain_validation_options : dvo.resource_record_name
  ]
}

resource "aws_route53_record" "api_alias" {
  count = local.create_route53 ? 1 : 0

  zone_id = var.route53_zone_id
  name    = var.api_domain_name
  type    = "A"

  alias {
    name                   = aws_lb.api.dns_name
    zone_id                = aws_lb.api.zone_id
    evaluate_target_health = true
  }
}

# Production web on Vercel. Add the domain in the Vercel dashboard first; Vercel issues the TLS
# certificate once this record resolves.
resource "aws_route53_record" "web_cname" {
  count = local.create_route53 ? 1 : 0

  zone_id = var.route53_zone_id
  name    = var.web_domain_name
  type    = "CNAME"
  ttl     = 300
  records = [var.web_cname_target]
}
