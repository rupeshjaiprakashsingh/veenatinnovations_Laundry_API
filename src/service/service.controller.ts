import {
  Controller, Get, Post, Body, Put, Param, Delete,
  UseGuards, ParseIntPipe, Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ServiceService } from './service.service';
import {
  CreateServiceDto, UpdateServiceDto,
  CreateProductDto, UpdateProductDto,
  CreateServicePriceDto, UpdateServicePriceDto,
  BulkPincodePricingDto,
} from './service.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('Service Management')
@Controller('services')
export class ServiceController {
  constructor(private readonly serviceService: ServiceService) {}

  // ──────────────────────────────────────────────────────────────────────────
  // IMPORTANT: Static/prefixed routes MUST come before :id routes in NestJS!
  // ──────────────────────────────────────────────────────────────────────────

  // --- ADMIN PRODUCT ENDPOINTS (must be before :id) ---
  @Get('admin/products')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee', 'DeliveryBoy')
  @ApiOperation({ summary: 'Get list of all products (Admin only)' })
  findAllProducts() {
    return this.serviceService.findAllProducts();
  }

  @Post('admin/products')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Create a new product (Admin only)' })
  createProduct(@Body() dto: CreateProductDto) {
    return this.serviceService.createProduct(dto);
  }

  @Put('admin/products/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Update a product (Admin only)' })
  updateProduct(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProductDto) {
    return this.serviceService.updateProduct(id, dto);
  }

  @Delete('admin/products/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin')
  @ApiOperation({ summary: 'Delete a product (SuperAdmin only)' })
  removeProduct(@Param('id', ParseIntPipe) id: number) {
    return this.serviceService.removeProduct(id);
  }

  // --- ADMIN SERVICE PRICE ENDPOINTS (must be before :id) ---
  @Get('admin/prices')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee', 'DeliveryBoy')
  @ApiOperation({ summary: 'Get list of all service prices (Admin only)' })
  findAllServicePrices() {
    return this.serviceService.findAllServicePrices();
  }

  @Post('admin/prices/bulk-pincode')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Bulk create or update service prices for a pincode with percentage adjustment' })
  applyBulkPincodePricing(@Body() dto: BulkPincodePricingDto) {
    return this.serviceService.applyBulkPincodePricing(dto);
  }

  @Delete('admin/prices/pincode/:pincode')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin')
  @ApiOperation({ summary: 'Delete all service price rules for a specific pincode (SuperAdmin only)' })
  removePincodePrices(@Param('pincode') pincode: string) {
    return this.serviceService.removePincodePrices(pincode);
  }

  @Post('admin/prices')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Create a service price mapping (Admin only)' })
  createServicePrice(@Body() dto: CreateServicePriceDto) {
    return this.serviceService.createServicePrice(dto);
  }

  @Put('admin/prices/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Update a service price mapping (Admin only)' })
  updateServicePrice(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateServicePriceDto) {
    return this.serviceService.updateServicePrice(id, dto);
  }

  @Delete('admin/prices/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin')
  @ApiOperation({ summary: 'Delete a service price mapping (SuperAdmin only)' })
  removeServicePrice(@Param('id', ParseIntPipe) id: number) {
    return this.serviceService.removeServicePrice(id);
  }

  // --- PUBLIC PRICING RESOLVE (must be before :id) ---
  @Public()
  @Get('pricing/resolve')
  @ApiOperation({ summary: 'Get dynamic pricing with pincode overrides (Android app uses this)' })
  getPricing(@Query('pincode') pincode?: string) {
    return this.serviceService.getPricing(pincode);
  }

  // --- PUBLIC: CHECK PINCODE SERVICEABILITY ---
  @Public()
  @Get('check-serviceability')
  @ApiOperation({ summary: 'Check if a pincode is within the serviceable area' })
  checkServiceability(@Query('pincode') pincode: string) {
    return this.serviceService.checkServiceability(pincode);
  }

  // --- CORE SERVICE CRUD ---
  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin')
  @ApiOperation({ summary: 'Create a new service (SuperAdmin only)' })
  @ApiResponse({ status: 201, description: 'Service created successfully' })
  create(@Body() createServiceDto: CreateServiceDto) {
    return this.serviceService.create(createServiceDto);
  }

  // --- PUBLIC: list active services only (used by Android app GET /services) ---
  @Public()
  @Get()
  @ApiOperation({ summary: 'Get all ACTIVE services (Android app)' })
  findAll() {
    return this.serviceService.findAll(false);
  }

  // --- ADMIN: list ALL services including inactive ---
  @Get('admin/all')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Get ALL services including inactive (Admin panel)' })
  findAllAdmin() {
    return this.serviceService.findAllAdmin();
  }

  @Put(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin', 'BranchManager', 'Employee')
  @ApiOperation({ summary: 'Update service details' })
  update(@Param('id', ParseIntPipe) id: number, @Body() updateServiceDto: UpdateServiceDto) {
    return this.serviceService.update(id, updateServiceDto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SuperAdmin')
  @ApiOperation({ summary: 'Delete a service (SuperAdmin only)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.serviceService.remove(id);
  }

  // NOTE: GET :id MUST be LAST — NestJS matches routes top-to-bottom
  // If it comes before static routes, "pricing" or "admin" would be matched as an ID param.
  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get service details by ID' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.serviceService.findOne(id);
  }
}
