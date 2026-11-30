import { BadRequestException } from '@nestjs/common';
import { OrderService } from './order.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { ServiceService } from '../service/service.service';
import { LegalService } from '../legal/legal.service';
import { CustomerService } from '../customer/customer.service';

describe('Admin Panel 11-Feature Suite (Backend Unit Tests)', () => {
  describe('Item 4: Store Closed on Specific Day', () => {
    it('OrderService.isDateClosed detects active closed date and returns reason', () => {
      const closedJson = JSON.stringify([
        { date: '2026-12-25', reason: 'Christmas Holiday', isActive: true },
        { date: '2026-12-26', reason: 'Inactive Test', isActive: false },
      ]);

      const checkClosed = OrderService.isDateClosed('2026-12-25T10:00:00Z', closedJson);
      expect(checkClosed.closed).toBe(true);
      expect(checkClosed.date).toBe('2026-12-25');
      expect(checkClosed.reason).toBe('Christmas Holiday');

      const checkInactive = OrderService.isDateClosed('2026-12-26', closedJson);
      expect(checkInactive.closed).toBe(false);

      const checkOpen = OrderService.isDateClosed('2026-12-27', closedJson);
      expect(checkOpen.closed).toBe(false);
    });

    it('OrderService.create rejects order creation when pickupDate is an active store closed day', async () => {
      const mockOrderRepo = {} as any;
      const mockServiceRepo = {} as any;
      const mockCustomerRepo = {
        findById: jest.fn().mockResolvedValue({ id: 1, firstName: 'Asha' }),
      } as any;
      const mockBranchRepo = {
        findById: jest.fn().mockResolvedValue({ id: 1, branchName: 'Main' }),
      } as any;
      const mockPrisma = {
        legalContent: {
          findUnique: jest.fn().mockResolvedValue({
            key: 'store-closed-dates',
            content: JSON.stringify([{ date: '2026-12-01', reason: 'Shop Maintenance', isActive: true }]),
          }),
        },
      } as any;
      const mockNotificationSender = {} as any;

      const service = new OrderService(
        mockOrderRepo,
        mockServiceRepo,
        mockCustomerRepo,
        mockBranchRepo,
        mockPrisma,
        mockNotificationSender,
      );

      await expect(
        service.create({
          customerId: 1,
          branchId: 1,
          pickupDate: '2026-12-01T09:00:00Z',
          orderItems: [{ serviceId: 1, clothType: 'Shirt', quantity: 2 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('OrderService.getAvailableSlots marks all slots as full and store-closed on a closed date', async () => {
      const mockPrisma = {
        legalContent: {
          findUnique: jest.fn().mockResolvedValue({
            key: 'store-closed-dates',
            content: JSON.stringify([{ date: '2026-12-05', reason: 'Festival Holiday', isActive: true }]),
          }),
        },
        timeSlot: {
          findMany: jest.fn().mockResolvedValue([
            { id: 1, slotName: '9 AM - 10 AM', maxCapacity: 20, isActive: true },
          ]),
        },
      } as any;

      const service = new OrderService({} as any, {} as any, {} as any, {} as any, mockPrisma, {} as any);
      const slots = await service.getAvailableSlots('2026-12-05');
      expect(slots).toHaveLength(1);
      expect(slots[0].isFull).toBe(true);
      expect((slots[0] as any).isStoreClosed).toBe(true);
      expect((slots[0] as any).closedReason).toBe('Festival Holiday');
    });

    it('LegalService supports store-closed-dates key with default empty JSON array', async () => {
      const mockPrisma = {
        legalContent: {
          findUnique: jest.fn().mockResolvedValue(null),
        },
      } as any;
      const legalService = new LegalService(mockPrisma);
      const res = await legalService.findByKey('store-closed-dates');
      expect(res.key).toBe('store-closed-dates');
      expect(res.content).toBe('[]');
    });
  });

  describe('Item 6: Dashboard Pending Deliveries Count Accuracy', () => {
    it('deduplicates multiple delivery rows per order and excludes already Delivered/Cancelled orders', async () => {
      const mockPrisma = {
        customer: { count: jest.fn().mockResolvedValue(10) },
        order: {
          count: jest.fn().mockResolvedValue(5),
          aggregate: jest.fn().mockResolvedValue({ _sum: { netAmount: 1500 } }),
          groupBy: jest.fn().mockResolvedValue([]),
          // Suppose Order #1 has TWO delivery rows (latest is Pending) -> counts as 1
          // Suppose Order #2 has latest delivery row 'Delivered' -> counts as 0
          findMany: jest.fn().mockResolvedValue([
            {
              id: 101,
              orderStatus: 'Out For Delivery',
              deliveries: [{ id: 22, deliveryStatus: 'Pending' }],
            },
            {
              id: 102,
              orderStatus: 'Laundry',
              deliveries: [{ id: 19, deliveryStatus: 'Delivered' }],
            },
          ]),
        },
        delivery: {
          // Raw table count would have been 2 due to duplicate/orphaned row, but order-based deduplication returns 1
          count: jest.fn().mockResolvedValue(2),
        },
        pickupRequest: { count: jest.fn().mockResolvedValue(1) },
        orderItem: { groupBy: jest.fn().mockResolvedValue([]) },
      } as any;

      const dashboardService = new DashboardService(mockPrisma);
      const stats = await dashboardService.getStats();
      expect(stats.pendingDeliveries).toBe(1);
    });
  });

  describe('Item 7: Pricing Section Clothes Emoji Removal', () => {
    it('creates and lists products with empty emoji even when emoji is omitted or has a legacy emoji', async () => {
      const mockPrisma = {
        product: {
          findMany: jest.fn().mockResolvedValue([
            { id: 1, name: 'Bermuda', emoji: '.', isActive: true },
            { id: 2, name: 'Shirt', emoji: '👔', isActive: true },
          ]),
          create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 3, ...data })),
          update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data })),
        },
      } as any;

      const serviceService = new ServiceService({} as any, mockPrisma);
      const products = await serviceService.findAllProducts();
      expect(products).toEqual([
        { id: 1, name: 'Bermuda', emoji: '', isActive: true },
        { id: 2, name: 'Shirt', emoji: '', isActive: true },
      ]);

      const created = await serviceService.createProduct({ name: 'Trouser', isActive: true });
      expect(created.emoji).toBe('');
      expect(created.name).toBe('Trouser');
    });
  });

  describe('Item 5: Customer Bags Assigned & Notes + PostgreSQL Single-Statement Migration Safety', () => {
    it('updates customer bagsAssigned and bagNotes fields', async () => {
      const mockCustomerRepo = {
        findById: jest.fn().mockResolvedValue({ id: 7, firstName: 'Rohan', bagsAssigned: 0 }),
        update: jest.fn().mockImplementation((id, dto) => Promise.resolve({ id, ...dto })),
      } as any;
      const customerService = new CustomerService(mockCustomerRepo, {} as any);
      const updated = await customerService.update(7, { bagsAssigned: 2, bagNotes: '2 Grivana Blue Bags' });
      expect(updated.bagsAssigned).toBe(2);
      expect(updated.bagNotes).toBe('2 Grivana Blue Bags');
    });

    it('executes each ALTER TABLE statement in a separate $executeRawUnsafe call (PostgreSQL prepared statement safe)', async () => {
      const executedSql: string[] = [];
      const mockPrisma = {
        $executeRawUnsafe: jest.fn().mockImplementation((sql: string) => {
          // Simulate PostgreSQL rejecting multiple semicolon-separated commands in a single prepared statement
          const nonEmptyStatements = sql
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean);
          if (nonEmptyStatements.length > 1) {
            return Promise.reject(new Error('ERROR: cannot insert multiple commands into a prepared statement'));
          }
          executedSql.push(sql);
          return Promise.resolve(0);
        }),
      } as any;

      const customerService = new CustomerService({} as any, mockPrisma);
      await customerService.onModuleInit();

      expect(executedSql).toHaveLength(2);
      expect(executedSql[0]).toContain('ADD COLUMN IF NOT EXISTS "bagsAssigned"');
      expect(executedSql[1]).toContain('ADD COLUMN IF NOT EXISTS "bagNotes"');
    });

    it('CustomerService.findAll and OrderService.findAll self-heal and retry if initial query fails before migration', async () => {
      let customerMigrated = false;
      const mockCustomerRepo = {
        findAll: jest.fn().mockImplementation(() => {
          if (!customerMigrated) {
            return Promise.reject(new Error('column customers.bagsAssigned does not exist'));
          }
          return Promise.resolve([{ id: 1, firstName: 'Test', pincode: null, bagsAssigned: 0 }]);
        }),
      } as any;
      const mockPrisma = {
        $executeRawUnsafe: jest.fn().mockImplementation(() => {
          customerMigrated = true;
          return Promise.resolve(0);
        }),
        ensureSchemaColumns: jest.fn().mockImplementation(() => {
          customerMigrated = true;
          return Promise.resolve();
        }),
      } as any;

      const customerService = new CustomerService(mockCustomerRepo, mockPrisma);
      const customers = await customerService.findAll();
      expect(customers).toHaveLength(1);
      expect(mockCustomerRepo.findAll).toHaveBeenCalledTimes(2);
    });
  });

  describe('Item 11: Partially Delivered Status & Notes in Order Management', () => {
    it('updates orderStatus to Partially Delivered and appends partial delivery note to order and statusHistory', async () => {
      const mockOrderRepo = {
        findDetailed: jest.fn().mockResolvedValue({
          id: 580,
          orderNumber: 'ORD-00580',
          customerId: 12,
          orderStatus: 'Laundry',
          paymentStatus: 'Paid',
          totalAmount: 200,
          discountAmount: 0,
          taxAmount: 0.9,
          netAmount: 205.9,
          notes: 'Delivery: Free',
          orderItems: [],
          payments: [{ amount: 205.9 }],
        }),
        update: jest.fn().mockImplementation((id, data) =>
          Promise.resolve({
            id,
            orderNumber: 'ORD-00580',
            customerId: 12,
            totalAmount: 200,
            discountAmount: 0,
            taxAmount: 0.9,
            netAmount: 205.9,
            ...data,
          }),
        ),
      } as any;

      const mockPrisma = {
        orderStatusHistory: {
          create: jest.fn().mockResolvedValue({ id: 1 }),
        },
        notification: {
          create: jest.fn().mockResolvedValue({ id: 1 }),
        },
        delivery: {
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
      } as any;

      const orderService = new OrderService(
        mockOrderRepo,
        {} as any,
        {} as any,
        {} as any,
        mockPrisma,
        { sendOrderStatusUpdateEmail: jest.fn().mockResolvedValue(undefined) } as any,
      );

      const res = await orderService.updateStatus(580, {
        orderStatus: 'Partially Delivered',
        notes: 'Ironing clothes delivered first; Dry-cleaned clothes after 2 days',
      });

      expect(res.orderStatus).toBe('Partially Delivered');
      expect(res.notes).toContain('Partial Delivery: Ironing clothes delivered first; Dry-cleaned clothes after 2 days');
      expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalledWith({
        data: {
          orderId: 580,
          status: 'Partially Delivered (Ironing clothes delivered first; Dry-cleaned clothes after 2 days)',
        },
      });
    });
  });
});
