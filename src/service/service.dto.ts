import { IsNotEmpty, IsString, IsNumber, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateServiceDto {
  @ApiProperty({ example: 'Standard Washing' })
  @IsString()
  @IsNotEmpty()
  serviceName!: string;

  @ApiProperty({ example: 'Washing' })
  @IsString()
  @IsNotEmpty()
  serviceType!: string;

  @ApiProperty({ example: 15.0 })
  @IsNumber()
  @IsNotEmpty()
  price!: number;

  @ApiProperty({ example: 'Thorough wash and dry cycle', required: false })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 24, required: false })
  @IsNumber()
  @IsOptional()
  estimatedHours?: number;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiProperty({ example: 'ic_service_premium_laundry', required: false })
  @IsString()
  @IsOptional()
  image?: string;

  @ApiProperty({ example: [{ name: 'Antiviral Cleaning', price: 5.0 }], required: false })
  @IsOptional()
  addons?: any;

  @ApiProperty({ example: [3], required: false })
  @IsOptional()
  linkedServiceIds?: any;
}

export class UpdateServiceDto {
  @ApiProperty({ example: 'Standard Washing', required: false })
  @IsString()
  @IsOptional()
  serviceName?: string;

  @ApiProperty({ example: 'Washing', required: false })
  @IsString()
  @IsOptional()
  serviceType?: string;

  @ApiProperty({ example: 15.0, required: false })
  @IsNumber()
  @IsOptional()
  price?: number;

  @ApiProperty({ example: 'Thorough wash and dry cycle', required: false })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 24, required: false })
  @IsNumber()
  @IsOptional()
  estimatedHours?: number;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiProperty({ example: 'ic_service_premium_laundry', required: false })
  @IsString()
  @IsOptional()
  image?: string;

  @ApiProperty({ example: [{ name: 'Antiviral Cleaning', price: 5.0 }], required: false })
  @IsOptional()
  addons?: any;

  @ApiProperty({ example: [3], required: false })
  @IsOptional()
  linkedServiceIds?: any;
}

export class CreateProductDto {
  @ApiProperty({ example: "Men's Shirt" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: '', required: false })
  @IsString()
  @IsOptional()
  emoji?: string;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateProductDto {
  @ApiProperty({ example: "Men's Shirt", required: false })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({ example: '', required: false })
  @IsString()
  @IsOptional()
  emoji?: string;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class CreateServicePriceDto {
  @ApiProperty({ example: 3 })
  @IsNumber()
  @IsNotEmpty()
  serviceId!: number;

  @ApiProperty({ example: 1 })
  @IsNumber()
  @IsNotEmpty()
  productId!: number;

  @ApiProperty({ example: '400001' })
  @IsString()
  @IsNotEmpty()
  pincode!: string;

  @ApiProperty({ example: 109.0 })
  @IsNumber()
  @IsNotEmpty()
  price!: number;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateServicePriceDto {
  @ApiProperty({ example: 3, required: false })
  @IsNumber()
  @IsOptional()
  serviceId?: number;

  @ApiProperty({ example: 1, required: false })
  @IsNumber()
  @IsOptional()
  productId?: number;

  @ApiProperty({ example: '400001', required: false })
  @IsString()
  @IsOptional()
  pincode?: string;

  @ApiProperty({ example: 109.0, required: false })
  @IsNumber()
  @IsOptional()
  price?: number;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class BulkPincodePricingDto {
  @ApiProperty({ example: '421103', description: 'Target pincode to configure for services and products' })
  @IsString()
  @IsNotEmpty()
  pincode!: string;

  @ApiProperty({ example: '421104', required: false, description: 'Optional previous pincode when editing/correcting a mistyped pincode' })
  @IsString()
  @IsOptional()
  previousPincode?: string;

  @ApiProperty({ example: 10, description: 'Percentage increase (+10) or decrease (-10) relative to DEFAULT/base price' })
  @IsNumber()
  percentageChange!: number;

  @ApiProperty({ example: [1, 2, 3], required: false, description: 'Selected service IDs (omit or empty for all active services)' })
  @IsOptional()
  serviceIds?: number[];

  @ApiProperty({ example: [1, 2, 3], required: false, description: 'Selected product IDs (omit or empty for all active products)' })
  @IsOptional()
  productIds?: number[];

  @ApiProperty({ example: 'DEFAULT', required: false, description: 'Reference base pincode (defaults to DEFAULT)' })
  @IsString()
  @IsOptional()
  basePincode?: string;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiProperty({
    required: false,
    description: 'Optional per-item overrides for default/base price and/or final pincode price',
  })
  @IsOptional()
  itemOverrides?: Array<{
    serviceId: number;
    productId: number;
    basePrice?: number;
    newPrice?: number;
    updateDefault?: boolean;
  }>;
}
