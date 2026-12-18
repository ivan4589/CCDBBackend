# ADR-001 — Reutilización de infraestructura local y autenticación NestJS

Fecha: 18 de diciembre de 2026.

Decisión: conservar PostgreSQL local existente (17.12 observado por el equipo), base ccdb_dev, usuario ccdb_admin, puerto 5433, volumen Compose ccdb_postgres_data. El PR #1 se adapta en la misma rama.

Se sustituye la decisión técnica previa de Supabase Auth por autenticación propia en NestJS en desarrollo y producción. Supabase Cloud se reserva para PostgreSQL y, si se valida, Storage en producción. Mailpit será el correo local; Resend se configurará en producción. No se exige Supabase CLI.

Los requisitos funcionales M01 no cambian: correo y contraseña, Google OAuth, OTP de seis dígitos, recuperación, sesiones, Google Authenticator (TOTP), roles y permisos, expedientes, representantes institucionales y controles de menores. Los mecanismos propios implican responsabilidad adicional de seguridad. Fase 2 deberá modelar identidad sin dependencia de auth.users, hash Argon2id, sesiones revocables y estados; fase 3 deberá implementar almacenamiento seguro de secretos TOTP, códigos OTP con expiración, límites de intentos, rotación de refresh tokens, protección CSRF donde corresponda, MFA, OAuth y recuperación. No habilitar autenticación real hasta validar controles. Los secretos de ejemplo no son válidos para autenticación.

El almacenamiento privado local se mantendrá fuera de rutas públicas y Git; no habrá rutas de descarga hasta implementar autorización por recurso y controles de archivos. El cambio no autoriza acceso automático a informes clínicos.

La especificación funcional previa conserva vigencia excepto por las decisiones técnicas aquí sustituidas. Este ADR no afirma que autenticación, SMTP o almacenamiento de archivos estén ya integrados.
