import { z } from 'zod'
import { KATEGORI } from './generus-categories'

// === Enums & Constants ===
export const KELOMPOK = ['BIG 1', 'BIG 2', 'Cakra', 'Limo', 'Meruyung'] as const
export { KATEGORI } from './generus-categories'
export const GENDER = ['L', 'P'] as const
export const ATTENDANCE_STATUS = ['hadir', 'izin'] as const
export const PARTICIPANT_STATUS = ['active', 'inactive'] as const
export const PENDING_STATUS = ['pending', 'approved', 'rejected'] as const

export const PERMISSION_REASONS = ['Sakit', 'Kerja', 'Lainnya'] as const

export const FORM_TYPE = ['desa', 'kelompok'] as const
export type FormTypeEnum = (typeof FORM_TYPE)[number]

// === Zod Schemas ===
export const kelompokSchema = z.enum(KELOMPOK)
export const kategoriSchema = z.enum(KATEGORI)
export const genderSchema = z.enum(GENDER)
export const attendanceStatusSchema = z.enum(ATTENDANCE_STATUS)
export const participantStatusSchema = z.enum(PARTICIPANT_STATUS)
export const pendingStatusSchema = z.enum(PENDING_STATUS)
export const permissionReasonSchema = z.enum(PERMISSION_REASONS)

// === Participant Schema ===
export const participantSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Nama wajib diisi'),
  gender: genderSchema,
  kelompok: kelompokSchema,
  kategori: kategoriSchema,
  isKhusus: z.boolean().default(false),
  status: participantStatusSchema.default('active'),
  birthDate: z.coerce.date().nullable().optional(),
  birthPlace: z.string().trim().max(100).nullable().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
})

export type Participant = z.infer<typeof participantSchema>
export const participantListSchema = z.array(participantSchema)

// === Attendance Form Config Schema ===
export const formBannerSchema = z.object({
  id: z.string().regex(/^[\w-]{1,80}$/),
  url: z
    .string()
    .max(4096)
    .regex(/^https:\/\/images\.unsplash\.com\/\S+$/),
  name: z.string().trim().min(1).max(200),
  username: z.string().regex(/^[\w.-]{1,100}$/),
})
export type FormBanner = z.infer<typeof formBannerSchema>

export const venueSchema = z.object({
  name: z.string().trim().min(1).max(100),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radius: z.number().int().min(1).max(100000),
})
export type Venue = z.infer<typeof venueSchema>

export const attendanceFormConfigSchema = z.object({
  venue: venueSchema.nullish(),
  banner: formBannerSchema.nullish().catch(null),
  id: z.string(),
  title: z.string().min(1, 'Judul wajib diisi'),
  description: z.string().nullable().optional(),
  date: z.coerce.date(),
  isActive: z.boolean().default(true),
  slug: z.string().min(1, 'Slug wajib diisi'),
  allowedCategories: z.array(kategoriSchema).default(['A', 'B', 'AR']),
  formType: z.enum(FORM_TYPE).default('desa'),
  kelompokId: z.string().uuid().nullable().default(null),
  kelompokName: z.string().nullable().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
})

export type AttendanceFormConfig = z.infer<typeof attendanceFormConfigSchema>
export const attendanceFormConfigListSchema = z.array(
  attendanceFormConfigSchema
)

// === Attendance Schema ===
export const attendanceSchema = z.object({
  id: z.string(),
  participantId: z.string().nullable(), // null jika pending participant
  formId: z.string().nullable().optional(), // Link ke specific form event
  formTitle: z.string().nullable().optional(), // Denormalized form title from join
  date: z.coerce.date(),
  timestamp: z.coerce.date(),
  status: attendanceStatusSchema,
  permissionReason: permissionReasonSchema.nullable().optional(),
  notes: z.string().nullable().optional(),
  // For pending/unmatched attendance
  tempName: z.string().nullable().optional(),
  tempKelompok: kelompokSchema.nullable().optional(),
  tempGender: genderSchema.nullable().optional(),
  tempKategori: kategoriSchema.nullable().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
})

export type Attendance = z.infer<typeof attendanceSchema>
export const attendanceListSchema = z.array(attendanceSchema)

// === Pending Participant Schema ===
export const pendingParticipantSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Nama wajib diisi'),
  suggestedKelompok: kelompokSchema,
  suggestedGender: genderSchema,
  suggestedKategori: kategoriSchema,
  birthPlace: z.string().optional().nullable(),
  birthDate: z.coerce.date().optional().nullable(),
  attendanceRefIds: z.array(z.string()), // linked attendance records
  status: pendingStatusSchema.default('pending'),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
})

export type PendingParticipant = z.infer<typeof pendingParticipantSchema>
export const pendingParticipantListSchema = z.array(pendingParticipantSchema)

// === Form Schemas (for input validation) ===
export const participantFormSchema = participantSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
})

export type ParticipantFormData = z.infer<typeof participantFormSchema>

export const attendanceFormSchema = z.object({
  participantId: z.string().nullable(),
  status: attendanceStatusSchema,
  permissionReason: permissionReasonSchema.nullable().optional(),
  notes: z.string().nullable().optional(),
  // For new participant submission
  tempName: z.string().nullable().optional(),
  tempKelompok: kelompokSchema.nullable().optional(),
  tempGender: genderSchema.nullable().optional(),
  tempKategori: kategoriSchema.nullable().optional(),
})

export type AttendanceFormData = z.infer<typeof attendanceFormSchema>
