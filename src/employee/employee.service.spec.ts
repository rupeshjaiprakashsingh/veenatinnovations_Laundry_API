import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EmployeeService } from './employee.service';

describe('EmployeeService - Admin Employee Info, Email & Password Update', () => {
  let service: EmployeeService;
  let mockRepo: {
    findAll: jest.Mock;
    findById: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
  };

  const existingEmployee = {
    id: 5,
    employeeCode: 'EMP-0005',
    fullName: 'Cobra Rider',
    email: 'cobra@laundry.com',
    mobileNumber: '7777777777',
    role: 'DeliveryBoy',
    branchId: 1,
    isActive: true,
    password: '$2b$10$existinghashedpasswordvalue',
  };

  beforeEach(() => {
    mockRepo = {
      findAll: jest.fn().mockResolvedValue([]),
      findById: jest.fn().mockResolvedValue(existingEmployee),
      update: jest.fn().mockImplementation(async (id, data) => ({
        ...existingEmployee,
        id,
        ...data,
      })),
      delete: jest.fn(),
    };
    service = new EmployeeService(mockRepo as any);
  });

  it('updates employee basic info, email, role, branch, and status without overwriting password when password is omitted', async () => {
    const result = await service.update(5, {
      fullName: '  Cobra Updated  ',
      email: '  cobra.new@laundry.com  ',
      mobileNumber: '  8888888888  ',
      role: 'BranchManager',
      branchId: 2,
      isActive: false,
    });

    expect(mockRepo.findAll).toHaveBeenCalledWith({
      where: { email: 'cobra.new@laundry.com', NOT: { id: 5 } },
    });
    expect(mockRepo.findAll).toHaveBeenCalledWith({
      where: { mobileNumber: '8888888888', NOT: { id: 5 } },
    });

    const passedData = mockRepo.update.mock.calls[0][1];
    expect(passedData).toEqual({
      fullName: 'Cobra Updated',
      email: 'cobra.new@laundry.com',
      mobileNumber: '8888888888',
      role: 'BranchManager',
      branchId: 2,
      isActive: false,
    });
    expect(passedData.password).toBeUndefined();
    expect(result.email).toBe('cobra.new@laundry.com');
  });

  it('hashes and updates password with bcrypt when admin provides a new password', async () => {
    await service.update(5, {
      fullName: 'Cobra Rider',
      email: 'cobra@laundry.com',
      password: 'NewSecretPassword123',
    });

    const passedData = mockRepo.update.mock.calls[0][1];
    expect(passedData.password).toBeDefined();
    expect(passedData.password).not.toBe('NewSecretPassword123');
    const matches = await bcrypt.compare('NewSecretPassword123', passedData.password);
    expect(matches).toBe(true);
  });

  it('does not overwrite existing password when password is an empty or whitespace string', async () => {
    await service.update(5, {
      fullName: 'Cobra Rider',
      password: '   ',
    });

    const passedData = mockRepo.update.mock.calls[0][1];
    expect(passedData.password).toBeUndefined();
  });

  it('throws BadRequestException if new password is shorter than 6 characters', async () => {
    await expect(
      service.update(5, {
        password: '12345',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('throws BadRequestException when updating to an email already used by another employee', async () => {
    mockRepo.findAll.mockResolvedValueOnce([{ id: 1, email: 'admin@laundry.com' }]);

    await expect(
      service.update(5, {
        email: 'admin@laundry.com',
      }),
    ).rejects.toThrow('Employee with this email already exists');
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('throws BadRequestException when updating to a mobile number already used by another employee', async () => {
    mockRepo.findAll.mockResolvedValueOnce([{ id: 1, mobileNumber: '9999999999' }]);

    await expect(
      service.update(5, {
        mobileNumber: '9999999999',
      }),
    ).rejects.toThrow('Employee with this mobile number already exists');
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('allows clearing branch assignment by passing branchId: null', async () => {
    await service.update(5, {
      branchId: null,
    });

    const passedData = mockRepo.update.mock.calls[0][1];
    expect(passedData.branchId).toBeNull();
  });

  it('throws NotFoundException when employee ID does not exist', async () => {
    mockRepo.findById.mockResolvedValueOnce(null);
    await expect(service.update(999, { fullName: 'Ghost' })).rejects.toThrow(NotFoundException);
  });
});
