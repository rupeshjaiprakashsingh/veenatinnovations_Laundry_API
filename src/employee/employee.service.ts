import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EmployeeRepository } from '../common/repositories/laundry.repositories';
import { UpdateEmployeeDto } from './employee.dto';

@Injectable()
export class EmployeeService {
  constructor(private readonly employeeRepository: EmployeeRepository) {}

  async findAll() {
    return this.employeeRepository.findAll({
      include: { branch: true },
    });
  }

  async findOne(id: number) {
    const employee = await this.employeeRepository.findById(id);
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }
    return employee;
  }

  async update(id: number, updateEmployeeDto: UpdateEmployeeDto) {
    await this.findOne(id); // Throws if not found

    const dataToUpdate: Record<string, any> = {};

    if (updateEmployeeDto.fullName !== undefined) {
      const fullNameTrimmed = updateEmployeeDto.fullName.trim();
      if (!fullNameTrimmed) {
        throw new BadRequestException('Full name cannot be empty');
      }
      dataToUpdate.fullName = fullNameTrimmed;
    }

    if (updateEmployeeDto.email !== undefined) {
      const emailTrimmed = updateEmployeeDto.email.trim();
      if (!emailTrimmed) {
        throw new BadRequestException('Email address cannot be empty');
      }
      const existing = await this.employeeRepository.findAll({
        where: {
          email: emailTrimmed,
          NOT: { id },
        },
      });
      if (existing.length > 0) {
        throw new BadRequestException('Employee with this email already exists');
      }
      dataToUpdate.email = emailTrimmed;
    }

    if (updateEmployeeDto.mobileNumber !== undefined) {
      const mobileTrimmed = updateEmployeeDto.mobileNumber.trim();
      if (!mobileTrimmed) {
        throw new BadRequestException('Mobile number cannot be empty');
      }
      const existing = await this.employeeRepository.findAll({
        where: {
          mobileNumber: mobileTrimmed,
          NOT: { id },
        },
      });
      if (existing.length > 0) {
        throw new BadRequestException('Employee with this mobile number already exists');
      }
      dataToUpdate.mobileNumber = mobileTrimmed;
    }

    if (updateEmployeeDto.password !== undefined) {
      const rawPassword = updateEmployeeDto.password.trim();
      if (rawPassword.length > 0) {
        if (rawPassword.length < 6) {
          throw new BadRequestException('Password must be at least 6 characters long');
        }
        dataToUpdate.password = await bcrypt.hash(rawPassword, 10);
      }
    }

    if (updateEmployeeDto.role !== undefined) {
      dataToUpdate.role = updateEmployeeDto.role;
    }

    if (updateEmployeeDto.branchId !== undefined) {
      dataToUpdate.branchId =
        updateEmployeeDto.branchId && Number(updateEmployeeDto.branchId) > 0
          ? Number(updateEmployeeDto.branchId)
          : null;
    }

    if (updateEmployeeDto.isActive !== undefined) {
      dataToUpdate.isActive = updateEmployeeDto.isActive;
    }

    return this.employeeRepository.update(id, dataToUpdate as any);
  }

  async remove(id: number) {
    const emp = await this.findOne(id);
    if (emp.role === 'SuperAdmin') {
      throw new BadRequestException('Cannot delete SuperAdmin employee');
    }
    return this.employeeRepository.delete(id);
  }
}
