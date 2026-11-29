import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateBannerDto {
  @ApiProperty({ example: 'Free Delivery', description: 'Banner title / primary text on image' })
  @IsString()
  @IsNotEmpty()
  title!: string;

  @ApiProperty({ example: 'Enjoy free doorstep delivery above 10 clothes', required: false, description: 'Optional subtitle / secondary text overlaid on banner image' })
  @IsString()
  @IsOptional()
  subtitle?: string;

  @ApiProperty({ example: 'https://example.com/banner1.jpg', description: 'Banner image URL or base64 data URL' })
  @IsString()
  @IsNotEmpty()
  imageUrl!: string;

  @ApiProperty({ example: 1, required: false, description: 'Banner display position (1 = first, 2 = second, etc.)' })
  @IsNumber()
  @IsOptional()
  displayOrder?: number;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateBannerDto {
  @ApiProperty({ example: 'Free Delivery', required: false })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiProperty({ example: 'Enjoy free doorstep delivery above 10 clothes', required: false })
  @IsString()
  @IsOptional()
  subtitle?: string;

  @ApiProperty({ example: 'https://example.com/banner1.jpg', required: false })
  @IsString()
  @IsOptional()
  imageUrl?: string;

  @ApiProperty({ example: 1, required: false, description: 'Banner display position (1 = first, 2 = second, etc.)' })
  @IsNumber()
  @IsOptional()
  displayOrder?: number;

  @ApiProperty({ example: true, required: false })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
