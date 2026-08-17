output "aws_region" {
  description = "AWS region resources are deployed in"
  value       = var.aws_region
}

output "bucket_name" {
  description = "Name of the S3 bucket storing original and transformed images"
  value       = aws_s3_bucket.images.bucket
}

output "cloudfront_domain_name" {
  description = "CloudFront distribution domain name to request images from, e.g. https://<this>/cat.jpg?size=200x200&format=webp"
  value       = aws_cloudfront_distribution.images.domain_name
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID"
  value       = aws_cloudfront_distribution.images.id
}

output "viewer_request_lambda_qualified_arn" {
  description = "Published version ARN of the viewer-request Lambda@Edge function"
  value       = aws_lambda_function.viewer_request.qualified_arn
}

output "origin_failover_function_url" {
  description = "Lambda Function URL for the origin-failover function (also used as the CloudFront secondary origin)"
  value       = aws_lambda_function_url.origin_failover.function_url
}
