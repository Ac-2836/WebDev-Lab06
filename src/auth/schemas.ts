import { z } from 'zod';

export const CredentialsSchema = z.object({
  email: z.email('Email không hợp lệ'),
  password: z
    .string()
    .min(6, 'Mật khẩu cần ít nhất 6 ký tự')
    .max(128, 'Mật khẩu tối đa 128 ký tự'),
});

export const RegistrationSchema = CredentialsSchema.extend({
  username: z
    .string()
    .trim()
    .min(2, 'Tên hiển thị cần 2-30 ký tự')
    .max(30, 'Tên hiển thị cần 2-30 ký tự'),
});

export type Credentials = z.infer<typeof CredentialsSchema>;
export type Registration = z.infer<typeof RegistrationSchema>;
