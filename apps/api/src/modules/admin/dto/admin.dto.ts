import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Max,
  Min
} from 'class-validator';
import {
  AdminRoleType,
  BillingCycle,
  ContentStatus,
  OrganizationStatus,
  ProviderCategory,
  ProviderHealthStatus,
  SubscriptionStatus,
  TelephonyProviderType,
  UserRole
} from '@talknex/shared';

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 150)
  name: string;

  @IsEmail()
  @IsNotEmpty()
  businessEmail: string;

  @IsOptional()
  @IsString()
  @Length(6, 25)
  phone?: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  industry: string;

  @IsOptional()
  @IsString()
  planId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(10000000)
  walletBalanceInr?: number;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  ownerName?: string;

  @IsOptional()
  @IsEmail()
  ownerEmail?: string;

  @IsOptional()
  @IsString()
  @Length(8, 128)
  ownerPassword?: string;
}

export class UpdateOrganizationDto {
  @IsOptional()
  @IsString()
  @Length(2, 150)
  name?: string;

  @IsOptional()
  @IsEmail()
  businessEmail?: string;

  @IsOptional()
  @IsString()
  @Length(6, 25)
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(2, 100)
  industry?: string;

  @IsOptional()
  @IsEnum(OrganizationStatus)
  status?: OrganizationStatus;

  @IsOptional()
  @IsString()
  planId?: string;
}

export class UpdateOrganizationStatusDto {
  @IsEnum(OrganizationStatus)
  status: OrganizationStatus;
}

export class CreateAdminUserDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  name: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsOptional()
  @IsString()
  @Length(8, 128)
  password?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsEnum(AdminRoleType)
  adminRole?: AdminRoleType;

  @IsOptional()
  @IsString()
  organizationId?: string;
}

export class UpdateAdminUserDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsEnum(AdminRoleType)
  adminRole?: AdminRoleType;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePlanDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(2, 240)
  tagline?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  monthlyPriceInr?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  yearlyPriceInr?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  callMinutesIncluded?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  voiceAgentsLimit?: number;

  @IsOptional()
  @IsBoolean()
  isPopular?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 60)
  ctaText?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  ctaHref?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateAiProviderDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 120)
  name: string;

  @IsEnum(ProviderCategory)
  category: ProviderCategory;

  @IsString()
  @IsNotEmpty()
  @Length(2, 80)
  adapterId: string;

  @IsOptional()
  @IsString()
  endpointUrl?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsString()
  apiKeyMasked?: string;

  @IsOptional()
  @IsEmail()
  accountEmail?: string;

  @IsOptional()
  @IsString()
  unitType?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimitUnits?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimitInr?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  autoFailover?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedModels?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedLanguages?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  latencyMs?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  usageSharePercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedCostPerUnit?: number;
}

export class UpdateAiProviderDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @IsOptional()
  @IsString()
  endpointUrl?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsEmail()
  accountEmail?: string;

  @IsOptional()
  @IsString()
  unitType?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimitUnits?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimitInr?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  estimatedCostPerUnit?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedModels?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedLanguages?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  latencyMs?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  autoFailover?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsEnum(ProviderHealthStatus)
  status?: ProviderHealthStatus;
}

export class UpdateTelephonyProviderDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @IsOptional()
  @IsString()
  sipTrunkEndpoint?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  phoneNumbers?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  concurrencyLimit?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsEnum(ProviderHealthStatus)
  status?: ProviderHealthStatus;
}

export class CreateTelephonyProviderDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 120)
  name: string;

  @IsEnum(TelephonyProviderType)
  providerType: TelephonyProviderType;

  @IsOptional()
  @IsString()
  sipTrunkEndpoint?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  phoneNumbers?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  concurrencyLimit?: number;
}

export class CreateSipTrunkPoolDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 120)
  name: string;

  @IsEnum(TelephonyProviderType)
  providerType: TelephonyProviderType;

  @IsString()
  @IsNotEmpty()
  sipHost: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  sipPort?: number;

  @IsOptional()
  @IsString()
  callerIdPrefix?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  phoneNumbers?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  maxChannels?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;

  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsOptional()
  @IsString()
  livekitTrunkId?: string;
}

export class UpdateSipTrunkPoolDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  sipHost?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  sipPort?: number;

  @IsOptional()
  @IsString()
  callerIdPrefix?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  phoneNumbers?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  maxChannels?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  organizationId?: string | null;

  @IsOptional()
  @IsString()
  livekitTrunkId?: string | null;
}

export class AssignSubscriptionDto {
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @IsString()
  @IsNotEmpty()
  planId: string;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(730)
  durationDays?: number;

  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;
}

export class UpdateSubscriptionDto {
  @IsOptional()
  @IsString()
  planId?: string;

  @IsOptional()
  @IsEnum(BillingCycle)
  billingCycle?: BillingCycle;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  extendDays?: number;
}

export class UpdateWebsiteSettingsDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  brandName?: string;

  @IsOptional()
  @IsString()
  @Length(2, 150)
  companyName?: string;

  @IsOptional()
  @IsString()
  @Length(2, 240)
  tagline?: string;

  @IsOptional()
  @IsEmail()
  supportEmail?: string;

  @IsOptional()
  @IsEmail()
  salesEmail?: string;

  @IsOptional()
  @IsString()
  @Length(6, 30)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @Length(5, 300)
  address?: string;

  @IsOptional()
  @IsObject()
  socialLinks?: Record<string, string>;
}

export class CreateBlogPostDto {
  @IsString()
  @IsNotEmpty()
  @Length(3, 200)
  title: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsString()
  @IsNotEmpty()
  @Length(10, 500)
  excerpt: string;

  @IsString()
  @IsNotEmpty()
  @Length(20, 50000)
  content: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  readingTimeMinutes?: number;

  @IsOptional()
  @IsString()
  authorId?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

export class CreateFaqDto {
  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  question: string;

  @IsString()
  @IsNotEmpty()
  @Length(5, 5000)
  answer: string;

  @IsOptional()
  @IsString()
  @Length(2, 60)
  category?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}

export class UpdateBlogPostDto {
  @IsOptional()
  @IsString()
  @Length(3, 200)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(10, 500)
  excerpt?: string;

  @IsOptional()
  @IsString()
  @Length(20, 50000)
  content?: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  readingTimeMinutes?: number;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

export class UpdateFaqDto {
  @IsOptional()
  @IsString()
  @Length(5, 500)
  question?: string;

  @IsOptional()
  @IsString()
  @Length(5, 5000)
  answer?: string;

  @IsOptional()
  @IsString()
  @Length(2, 60)
  category?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}

export class CreateUseCaseDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  slug: string;

  @IsString()
  @IsNotEmpty()
  @Length(3, 200)
  title: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 80)
  industry: string;

  @IsString()
  @IsNotEmpty()
  @Length(5, 500)
  summary: string;

  @IsString()
  @IsNotEmpty()
  @Length(5, 2000)
  problemStatement: string;

  @IsString()
  @IsNotEmpty()
  @Length(5, 2000)
  solutionOverview: string;

  @IsOptional()
  @IsArray()
  sampleDialogue?: any[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benefits?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateUseCaseDto {
  @IsOptional()
  @IsString()
  @Length(3, 200)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(2, 80)
  industry?: string;

  @IsOptional()
  @IsString()
  @Length(5, 500)
  summary?: string;

  @IsOptional()
  @IsString()
  @Length(5, 2000)
  problemStatement?: string;

  @IsOptional()
  @IsString()
  @Length(5, 2000)
  solutionOverview?: string;

  @IsOptional()
  @IsArray()
  sampleDialogue?: any[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benefits?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateWebsitePageDto {
  @IsString()
  @IsNotEmpty()
  @Length(1, 120)
  slug: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 200)
  title: string;

  @IsOptional()
  @IsString()
  @Length(0, 600)
  description?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  metaTitle?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  metaDescription?: string;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

export class UpdateWebsitePageDto {
  @IsOptional()
  @IsString()
  @Length(2, 200)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(0, 600)
  description?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  metaTitle?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  metaDescription?: string;

  @IsOptional()
  @IsEnum(ContentStatus)
  status?: ContentStatus;
}

export class UpsertPageSectionDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  sectionKey: string;

  @IsString()
  @IsNotEmpty()
  @Length(1, 300)
  heading: string;

  @IsOptional()
  @IsString()
  @Length(0, 600)
  subheading?: string;

  @IsObject()
  content: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePageSectionDto {
  @IsOptional()
  @IsString()
  @Length(1, 300)
  heading?: string;

  @IsOptional()
  @IsString()
  @Length(0, 600)
  subheading?: string;

  @IsOptional()
  @IsObject()
  content?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateNavigationItemDto {
  @IsString()
  @IsNotEmpty()
  @Length(1, 100)
  label: string;

  @IsString()
  @IsNotEmpty()
  @Length(1, 240)
  href: string;

  @IsString()
  @IsNotEmpty()
  menuLocation: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateNavigationItemDto {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  label?: string;

  @IsOptional()
  @IsString()
  @Length(1, 240)
  href?: string;

  @IsOptional()
  @IsString()
  menuLocation?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateIntegrationDto {
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  slug: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 120)
  name: string;

  @IsString()
  @IsNotEmpty()
  @Length(2, 60)
  category: string;

  @IsString()
  @IsNotEmpty()
  @Length(5, 600)
  description: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  capabilities?: string[];

  @IsString()
  @IsNotEmpty()
  @Length(5, 2000)
  connectionGuide: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;
}

export class UpdateIntegrationDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(2, 60)
  category?: string;

  @IsOptional()
  @IsString()
  @Length(5, 600)
  description?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  capabilities?: string[];

  @IsOptional()
  @IsString()
  @Length(5, 2000)
  connectionGuide?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  orderIndex?: number;
}
