locals {
  s3_origin_id             = "s3-images"
  origin_failover_id       = "lambda-origin-failover"
  origin_group_id          = "image-origin-group"
  origin_failover_hostname = trimsuffix(trimprefix(aws_lambda_function_url.origin_failover.function_url, "https://"), "/")
}

resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "${var.project_name}-s3-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_origin_access_control" "lambda_function_url" {
  name                              = "${var.project_name}-lambda-oac"
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# The viewer-request Lambda@Edge function already rewrites the incoming
# request into a self-describing path (/transformed/{file}/{size}.{format})
# and strips the querystring, so the cache key doesn't need to consider
# querystring, cookies, or headers.
resource "aws_cloudfront_cache_policy" "images" {
  name        = "${var.project_name}-images-cache-policy"
  min_ttl     = 0
  default_ttl = 86400
  max_ttl     = 31536000

  parameters_in_cache_key_and_forwarded_to_origin {
    cookies_config {
      cookie_behavior = "none"
    }
    headers_config {
      header_behavior = "none"
    }
    query_strings_config {
      query_string_behavior = "none"
    }

    enable_accept_encoding_gzip   = true
    enable_accept_encoding_brotli = true
  }
}

resource "aws_cloudfront_distribution" "images" {
  enabled     = true
  comment     = "${var.project_name} image transformation CDN"
  price_class = var.cloudfront_price_class

  # Both origins share the same /images prefix so CloudFront's origin group
  # failover sees a consistent object namespace regardless of which member
  # handles the request. Objects live in S3 under images/originals/... and
  # images/transformed/... accordingly; the origin-failover Lambda accounts
  # for this prefix itself (see lambdas/origin-failover/src/index.mjs).
  origin {
    origin_id                = local.s3_origin_id
    domain_name              = aws_s3_bucket.images.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
    origin_path              = "/images"
  }

  origin {
    origin_id                = local.origin_failover_id
    domain_name              = local.origin_failover_hostname
    origin_access_control_id = aws_cloudfront_origin_access_control.lambda_function_url.id
    origin_path              = "/images"

    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  origin_group {
    origin_id = local.origin_group_id

    failover_criteria {
      status_codes = [403, 404]
    }

    member {
      origin_id = local.s3_origin_id
    }

    member {
      origin_id = local.origin_failover_id
    }
  }

  default_cache_behavior {
    target_origin_id       = local.origin_group_id
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    cache_policy_id = aws_cloudfront_cache_policy.images.id

    lambda_function_association {
      event_type   = "viewer-request"
      lambda_arn   = aws_lambda_function.viewer_request.qualified_arn
      include_body = false
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = local.common_tags
}
