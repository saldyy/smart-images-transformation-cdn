variable "aws_region" {
  description = "AWS region to deploy resources into"
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Name used to prefix/tag resources"
  type        = string
  default     = "smart-images-transformer-cdn"
}

variable "environment" {
  description = "Deployment environment (e.g. dev, staging, prod)"
  type        = string
  default     = "dev"
}

variable "bucket_name" {
  description = "Name of the S3 bucket that stores original and transformed images. S3 bucket names must be globally unique; override this if the default is already taken."
  type        = string
  default     = null
}

variable "cloudfront_price_class" {
  description = "CloudFront price class controlling which edge locations serve the distribution"
  type        = string
  default     = "PriceClass_100"
}
