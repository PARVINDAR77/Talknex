import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { ContactEnquiryModel, DemoBookingModel, LeadStatus, BookingStatus } from '@talknex/shared';

@Injectable()
export class AdminLeadsService {
  constructor(private readonly prisma: PrismaService) {}

  async listDemoBookings(query: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { company: { contains: search, mode: 'insensitive' } }
      ];
    }
    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    }

    const [total, items] = await Promise.all([
      this.prisma.demoBooking.count({ where }),
      this.prisma.demoBooking.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' }
      })
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async listContactEnquiries(query: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const search = query.search?.trim();

    const where: any = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { company: { contains: search, mode: 'insensitive' } }
      ];
    }
    if (query.status && query.status !== 'ALL') {
      where.status = query.status;
    }

    const [total, items] = await Promise.all([
      this.prisma.contactEnquiry.count({ where }),
      this.prisma.contactEnquiry.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' }
      })
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  async updateBookingStatus(id: string, status: BookingStatus): Promise<DemoBookingModel> {
    const existing = await this.prisma.demoBooking.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Demo booking '${id}' not found`);
    }

    const updated = await this.prisma.demoBooking.update({
      where: { id },
      data: { status: status as any }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'DEMO_BOOKING_STATUS_UPDATE',
        entityType: 'DemoBooking',
        entityId: id,
        payload: { status }
      }
    });

    return updated as unknown as DemoBookingModel;
  }

  async updateEnquiryStatus(id: string, status: LeadStatus): Promise<ContactEnquiryModel> {
    const existing = await this.prisma.contactEnquiry.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Contact enquiry '${id}' not found`);
    }

    const updated = await this.prisma.contactEnquiry.update({
      where: { id },
      data: { status: status as any }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'CONTACT_ENQUIRY_STATUS_UPDATE',
        entityType: 'ContactEnquiry',
        entityId: id,
        payload: { status }
      }
    });

    return updated as unknown as ContactEnquiryModel;
  }
}
