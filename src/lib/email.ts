import nodemailer from 'nodemailer'

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? 'localhost',
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: false,
  auth: process.env.SMTP_USER ? {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  } : undefined,
})

const FROM = (process.env.EMAIL_FROM ?? 'Prospera <noreply@mail.arenoxempire.com>').replace(/^"|"$/g, '')
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Administrateur',
  ADMIN: 'Administrateur',
  CASHIER: 'Caissier',
  CONTROLLER: 'Contrôleur',
  COLLECTOR: 'Collecteur',
}

const PURPOSE_LABELS: Record<string, string> = {
  CONFIRM_HANDOVER: 'Confirmer un versement',
  DEACTIVATE_USER: 'Désactiver un utilisateur',
  VOID_COLLECTION: 'Annuler un encaissement',
  RESET_PASSWORD: 'Réinitialisation du mot de passe',
}

// ── Shared layout helpers ──────────────────────────────────────────────────────

function emailHeader(subtitle?: string) {
  return `
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#0D2137;">
      <tr>
        <td align="center" style="padding:28px 40px 24px;">
          <table cellpadding="0" cellspacing="0" role="presentation" style="margin:0 auto;">
            <tr>
              <td style="background:#D4A017;width:48px;height:48px;text-align:center;vertical-align:middle;border-radius:12px;">
                <strong style="color:#ffffff;font-size:24px;font-family:Arial,Helvetica,sans-serif;line-height:48px;display:block;">P</strong>
              </td>
              <td style="padding-left:14px;vertical-align:middle;">
                <div style="color:#ffffff;font-size:21px;font-weight:700;font-family:Arial,Helvetica,sans-serif;line-height:1.2;letter-spacing:-0.3px;">Prospera</div>
                <div style="color:#D4A017;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:1.5px;margin-top:4px;">${subtitle ?? 'Gestion des tontines'}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="height:4px;background:linear-gradient(90deg,#D4A017,#f59e0b,#D4A017);font-size:0;line-height:0;">&nbsp;</td>
      </tr>
    </table>`
}

function emailFooter(note?: string) {
  return `
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#0D2137;margin-top:0;">
      <tr>
        <td style="height:4px;background:linear-gradient(90deg,#D4A017,#f59e0b,#D4A017);font-size:0;line-height:0;">&nbsp;</td>
      </tr>
      <tr>
        <td align="center" style="padding:24px 40px;">
          <p style="color:#94a3b8;font-size:13px;font-family:Arial,Helvetica,sans-serif;margin:0 0 6px 0;">
            <strong style="color:#D4A017;">Prospera</strong> &mdash; Système de gestion des tontines
          </p>
          ${note ? `<p style="color:#64748b;font-size:11px;font-family:Arial,Helvetica,sans-serif;margin:6px 0 0 0;">${note}</p>` : ''}
          <p style="color:#475569;font-size:11px;font-family:Arial,Helvetica,sans-serif;margin:6px 0 0 0;">
            Ce message est généré automatiquement &mdash; merci de ne pas y répondre.
          </p>
        </td>
      </tr>
    </table>`
}

function wrapEmail(title: string, content: string, subtitle?: string) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#f1f5f9;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <!-- Outer card -->
        <table width="600" cellpadding="0" cellspacing="0" role="presentation" style="max-width:600px;width:100%;background:#ffffff;border-radius:0;overflow:hidden;">
          ${emailHeader(subtitle)}
          <!-- Body -->
          <tr>
            <td style="padding:36px 40px;">
              ${content}
            </td>
          </tr>
          ${emailFooter()}
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function statCard(label: string, value: string, sub: string, color: string) {
  return `
    <td style="width:25%;padding:0 6px;vertical-align:top;">
      <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
             style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;border-top:3px solid ${color};">
        <tr>
          <td style="padding:16px 14px;">
            <div style="color:#64748b;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:8px;">${label}</div>
            <div style="color:#0f172a;font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;line-height:1.1;">${value}</div>
            <div style="color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;margin-top:6px;">${sub}</div>
          </td>
        </tr>
      </table>
    </td>`
}

// ── 1. OTP / Verification code ────────────────────────────────────────────────

export async function sendOtpEmail(opts: {
  to: string
  firstName: string
  code: string
  purpose: string
  expiresAt: Date
}) {
  const { to, firstName, code, purpose, expiresAt } = opts
  const label = PURPOSE_LABELS[purpose] ?? purpose
  const expiryStr = expiresAt.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Lome', hour: '2-digit', minute: '2-digit' })

  const content = `
    <h2 style="color:#0D2137;font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin:0 0 8px 0;">Code de vérification</h2>
    <p style="color:#64748b;font-size:14px;font-family:Arial,Helvetica,sans-serif;margin:0 0 24px 0;">Authentification sécurisée</p>

    <p style="color:#334155;font-size:15px;font-family:Arial,Helvetica,sans-serif;margin:0 0 8px 0;">
      Bonjour <strong style="color:#0D2137;">${firstName}</strong>,
    </p>
    <p style="color:#475569;font-size:14px;font-family:Arial,Helvetica,sans-serif;line-height:1.6;margin:0 0 28px 0;">
      Vous avez demandé un code de vérification pour l'action suivante&nbsp;:
      <strong style="color:#0D2137;">${label}</strong>.
    </p>

    <!-- Code block -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:28px;">
      <tr>
        <td align="center" style="background:linear-gradient(135deg,#0D2137,#1a3a5c);border-radius:12px;padding:28px 24px;">
          <div style="color:#94a3b8;font-size:12px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:2px;margin-bottom:16px;">Code à usage unique</div>
          <div style="color:#D4A017;font-size:42px;font-weight:900;font-family:'Courier New',Courier,monospace;letter-spacing:16px;line-height:1;">${code}</div>
          <div style="color:#64748b;font-size:12px;font-family:Arial,Helvetica,sans-serif;margin-top:16px;">Expire à <strong style="color:#94a3b8;">${expiryStr}</strong></div>
        </td>
      </tr>
    </table>

    <!-- Security note -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
      <tr>
        <td style="background:#fef3c7;border-left:4px solid #D4A017;border-radius:0 8px 8px 0;padding:14px 16px;">
          <p style="color:#78350f;font-size:13px;font-family:Arial,Helvetica,sans-serif;margin:0;line-height:1.5;">
            <strong>Sécurité&nbsp;:</strong> Ne partagez jamais ce code. L'équipe Prospera ne vous demandera jamais votre code de vérification.
            Si vous n'avez pas demandé ce code, ignorez cet email.
          </p>
        </td>
      </tr>
    </table>`

  await transporter.sendMail({
    from: FROM,
    to,
    subject: `Code de vérification — ${label}`,
    html: wrapEmail(`Code de vérification — ${label}`, content, 'Sécurité'),
  })
}

// ── 2. Welcome / New account ──────────────────────────────────────────────────

export async function sendWelcomeEmail(opts: {
  to: string
  firstName: string
  lastName: string
  role: string
  phone: string
  password?: string
  pin?: string
}) {
  const { to, firstName, lastName, role, phone, password, pin } = opts
  const credLabel = pin ? 'PIN mobile' : 'Mot de passe'
  const credValue = pin ?? password ?? ''
  const roleLabel = ROLE_LABELS[role] ?? role

  const content = `
    <h2 style="color:#0D2137;font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin:0 0 8px 0;">Bienvenue sur Prospera&nbsp;!</h2>
    <p style="color:#64748b;font-size:14px;font-family:Arial,Helvetica,sans-serif;margin:0 0 24px 0;">Votre compte a été créé avec succès</p>

    <p style="color:#334155;font-size:15px;font-family:Arial,Helvetica,sans-serif;margin:0 0 8px 0;">
      Bonjour <strong style="color:#0D2137;">${firstName} ${lastName}</strong>,
    </p>
    <p style="color:#475569;font-size:14px;font-family:Arial,Helvetica,sans-serif;line-height:1.6;margin:0 0 24px 0;">
      Votre accès à la plateforme <strong>Prospera</strong> a été configuré.
      Vous trouverez ci-dessous vos identifiants de connexion.
    </p>

    <!-- Credentials card -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
           style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:24px;">
      <tr>
        <td style="padding:20px 24px;">
          <div style="color:#D4A017;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:1.5px;font-weight:700;margin-bottom:16px;">Vos identifiants</div>
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;width:40%;">Profil</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;">
                <span style="background:#0D2137;color:#D4A017;font-size:12px;font-family:Arial,Helvetica,sans-serif;font-weight:600;padding:3px 10px;border-radius:20px;">${roleLabel}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Téléphone</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;font-family:Arial,Helvetica,sans-serif;">${phone}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">${credLabel}</td>
              <td style="padding:9px 0;color:#D4A017;font-size:20px;font-weight:800;font-family:'Courier New',Courier,monospace;letter-spacing:4px;">${credValue}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Warning -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:28px;">
      <tr>
        <td style="background:#fef2f2;border-left:4px solid #dc2626;border-radius:0 8px 8px 0;padding:14px 16px;">
          <p style="color:#991b1b;font-size:13px;font-family:Arial,Helvetica,sans-serif;margin:0;line-height:1.5;">
            <strong>Important&nbsp;:</strong> Pour votre sécurité, veuillez changer votre mot de passe dès votre première connexion.
            Ne partagez jamais vos identifiants.
          </p>
        </td>
      </tr>
    </table>`

  await transporter.sendMail({
    from: FROM,
    to,
    subject: 'Bienvenue sur Prospera — Vos accès',
    html: wrapEmail('Bienvenue sur Prospera', content, 'Nouveau compte'),
  })
}

// ── 3. New device alert ───────────────────────────────────────────────────────

export async function sendNewDeviceAlert(opts: {
  collectorName: string
  collectorPhone: string
  model: string
  androidId: string
  appVersion: string
  lat?: number
  lng?: number
  deviceId: string
}) {
  if (!ADMIN_EMAIL) return
  const { collectorName, collectorPhone, model, androidId, appVersion, lat, lng } = opts

  const locationRow = lat && lng
    ? `<tr>
        <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;width:40%;">Localisation</td>
        <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;font-size:13px;font-family:Arial,Helvetica,sans-serif;">
          <a href="https://www.google.com/maps?q=${lat},${lng}" style="color:#1e40af;text-decoration:none;">
            ${lat.toFixed(5)}, ${lng.toFixed(5)}&nbsp;&rarr; Voir sur la carte
          </a>
        </td>
      </tr>`
    : `<tr>
        <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Localisation</td>
        <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#94a3b8;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Non disponible</td>
      </tr>`

  const content = `
    <!-- Alert banner -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:24px;">
      <tr>
        <td style="background:#fef2f2;border:1px solid #fecaca;border-left:5px solid #dc2626;border-radius:0 8px 8px 0;padding:16px 20px;">
          <div style="color:#dc2626;font-size:16px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin-bottom:4px;">
            ⚠ Nouvel appareil détecté
          </div>
          <div style="color:#7f1d1d;font-size:13px;font-family:Arial,Helvetica,sans-serif;line-height:1.5;">
            Un collecteur tente de se connecter depuis un appareil inconnu. Votre approbation est requise avant qu'il puisse accéder à l'application.
          </div>
        </td>
      </tr>
    </table>

    <h2 style="color:#0D2137;font-size:20px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin:0 0 20px 0;">Détails de l'appareil</h2>

    <!-- Device details -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
           style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:28px;">
      <tr>
        <td style="padding:20px 24px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;width:40%;">Collecteur</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${collectorName}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Téléphone</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${collectorPhone}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Modèle d'appareil</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${model || '—'}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">ID Android</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;font-family:'Courier New',Courier,monospace;">${androidId}</td>
            </tr>
            <tr>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Version app</td>
              <td style="padding:9px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;font-family:Arial,Helvetica,sans-serif;">${appVersion}</td>
            </tr>
            ${locationRow}
          </table>
        </td>
      </tr>
    </table>

    <!-- Action note -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
      <tr>
        <td style="background:#f0f9ff;border-left:4px solid #0D2137;border-radius:0 8px 8px 0;padding:14px 16px;">
          <p style="color:#0c4a6e;font-size:13px;font-family:Arial,Helvetica,sans-serif;margin:0;line-height:1.5;">
            Connectez-vous au tableau de bord Prospera pour <strong>approuver</strong> ou <strong>refuser</strong> cet appareil dans la section <em>Appareils</em>.
          </p>
        </td>
      </tr>
    </table>`

  await transporter.sendMail({
    from: FROM,
    to: ADMIN_EMAIL,
    subject: `⚠ Nouvel appareil — ${collectorName} — approbation requise`,
    html: wrapEmail(`Nouvel appareil — ${collectorName}`, content, 'Alerte Sécurité'),
  })
}

// ── 4. Handover confirmation alert ────────────────────────────────────────────

export async function sendHandoverAlert(opts: {
  collectorName: string
  businessDate: string
  expectedAmount: number
  receivedAmount: number
  difference: number
  cashierName: string
  confirmedAt: Date
}) {
  if (!ADMIN_EMAIL) return
  const { collectorName, businessDate, expectedAmount, receivedAmount, difference, cashierName, confirmedAt } = opts

  const isExact = difference === 0
  const isSurplus = difference > 0
  const statusColor = isExact ? '#16a34a' : isSurplus ? '#d97706' : '#dc2626'
  const statusBg = isExact ? '#f0fdf4' : isSurplus ? '#fffbeb' : '#fef2f2'
  const statusBorder = isExact ? '#bbf7d0' : isSurplus ? '#fde68a' : '#fecaca'
  const statusText = isExact
    ? '✓ Montant exact — Aucun écart'
    : isSurplus
      ? `+${difference.toLocaleString('fr-FR')} F CFA (surplus)`
      : `${difference.toLocaleString('fr-FR')} F CFA (manquant)`
  const statusLabel = isExact ? 'Conforme' : isSurplus ? 'Surplus' : 'Manquant'
  const confirmedAtStr = confirmedAt.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Lome', hour: '2-digit', minute: '2-digit' })

  const content = `
    <h2 style="color:#0D2137;font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin:0 0 4px 0;">Versement confirmé</h2>
    <p style="color:#64748b;font-size:14px;font-family:Arial,Helvetica,sans-serif;margin:0 0 24px 0;">${businessDate}</p>

    <!-- Status banner -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:24px;">
      <tr>
        <td style="background:${statusBg};border:1px solid ${statusBorder};border-radius:8px;padding:16px 20px;text-align:center;">
          <div style="color:${statusColor};font-size:18px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${statusText}</div>
          <div style="color:${statusColor};font-size:12px;font-family:Arial,Helvetica,sans-serif;margin-top:4px;opacity:0.8;">${statusLabel}</div>
        </td>
      </tr>
    </table>

    <!-- Amount comparison -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:24px;">
      <tr>
        <td style="width:50%;padding:0 6px 0 0;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
                 style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;border-top:3px solid #64748b;">
            <tr>
              <td style="padding:16px 18px;">
                <div style="color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:1px;font-family:Arial,Helvetica,sans-serif;margin-bottom:8px;">Attendu</div>
                <div style="color:#0f172a;font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${expectedAmount.toLocaleString('fr-FR')}</div>
                <div style="color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;margin-top:4px;">F CFA</div>
              </td>
            </tr>
          </table>
        </td>
        <td style="width:50%;padding:0 0 0 6px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
                 style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;border-top:3px solid ${statusColor};">
            <tr>
              <td style="padding:16px 18px;">
                <div style="color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:1px;font-family:Arial,Helvetica,sans-serif;margin-bottom:8px;">Reçu</div>
                <div style="color:${statusColor};font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">${receivedAmount.toLocaleString('fr-FR')}</div>
                <div style="color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;margin-top:4px;">F CFA</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Details -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
           style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
      <tr>
        <td style="padding:20px 24px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr>
              <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;width:50%;">Collecteur</td>
              <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-weight:600;font-family:Arial,Helvetica,sans-serif;">${collectorName}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Caissier</td>
              <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${cashierName}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Date</td>
              <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${businessDate}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#64748b;font-size:13px;font-family:Arial,Helvetica,sans-serif;">Confirmé à</td>
              <td style="padding:8px 0;color:#0f172a;font-size:14px;font-family:Arial,Helvetica,sans-serif;">${confirmedAtStr}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`

  await transporter.sendMail({
    from: FROM,
    to: ADMIN_EMAIL,
    subject: `Versement confirmé — ${collectorName} — ${businessDate}`,
    html: wrapEmail(`Versement — ${collectorName}`, content, 'Caisse'),
  })
}

// ── 5. Daily summary report ───────────────────────────────────────────────────

export async function sendDailySummary(opts: {
  date: string
  collected: number
  collectionsCount: number
  versed: number
  versedsCount: number
  gap: number
  activeCollectors: number
  pendingVoids: number
  handovers: Array<{ collector: { firstName: string; lastName: string } | null; expectedAmount: number; receivedAmount: number | null; status: string }>
}) {
  if (!ADMIN_EMAIL) return
  const { date, collected, collectionsCount, versed, versedsCount, gap, activeCollectors, pendingVoids, handovers } = opts

  const gapColor = gap === 0 ? '#16a34a' : gap > 0 ? '#d97706' : '#dc2626'
  const gapBg = gap === 0 ? '#f0fdf4' : gap > 0 ? '#fffbeb' : '#fef2f2'
  const gapBorder = gap === 0 ? '#16a34a' : gap > 0 ? '#d97706' : '#dc2626'
  const gapLabel = gap === 0 ? 'Aucun écart' : gap > 0 ? 'Surplus terrain' : 'Déficit terrain'
  const gapFormatted = gap === 0 ? '0 F' : `${gap > 0 ? '+' : ''}${gap.toLocaleString('fr-FR')} F`

  const confirmedCount = handovers.filter(h => h.status === 'CONFIRMED' || h.status === 'VALIDATED').length
  const pendingHandovers = handovers.length - confirmedCount

  // Handover rows
  const handoverRows = handovers.map((h, i) => {
    const isOdd = i % 2 === 1
    const name = `${h.collector?.firstName ?? ''} ${h.collector?.lastName ?? ''}`.trim() || '—'
    const received = h.receivedAmount ?? 0
    const diff = received - h.expectedAmount
    const isConfirmed = h.status === 'CONFIRMED' || h.status === 'VALIDATED'
    const statusBadgeBg = isConfirmed ? '#f0fdf4' : '#fffbeb'
    const statusBadgeColor = isConfirmed ? '#16a34a' : '#d97706'
    const statusText = isConfirmed ? '✓ Confirmé' : '⏳ En attente'
    const diffText = diff === 0 ? '—' : diff > 0 ? `+${diff.toLocaleString('fr-FR')}` : diff.toLocaleString('fr-FR')
    const diffColor = diff === 0 ? '#94a3b8' : diff > 0 ? '#d97706' : '#dc2626'
    return `
      <tr style="background:${isOdd ? '#f8fafc' : '#ffffff'};">
        <td style="padding:10px 14px;font-size:13px;font-family:Arial,Helvetica,sans-serif;color:#0f172a;border-bottom:1px solid #f1f5f9;">${name}</td>
        <td style="padding:10px 14px;font-size:13px;font-family:Arial,Helvetica,sans-serif;color:#334155;text-align:right;border-bottom:1px solid #f1f5f9;">${h.expectedAmount.toLocaleString('fr-FR')}</td>
        <td style="padding:10px 14px;font-size:13px;font-family:Arial,Helvetica,sans-serif;color:#334155;text-align:right;border-bottom:1px solid #f1f5f9;">${received.toLocaleString('fr-FR')}</td>
        <td style="padding:10px 14px;font-size:13px;font-family:Arial,Helvetica,sans-serif;color:${diffColor};text-align:right;font-weight:600;border-bottom:1px solid #f1f5f9;">${diffText}</td>
        <td style="padding:10px 14px;text-align:center;border-bottom:1px solid #f1f5f9;">
          <span style="background:${statusBadgeBg};color:${statusBadgeColor};font-size:11px;font-family:Arial,Helvetica,sans-serif;font-weight:700;padding:3px 10px;border-radius:20px;white-space:nowrap;">${statusText}</span>
        </td>
      </tr>`
  }).join('')

  const handoverSection = handovers.length > 0 ? `
    <!-- Section header -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:32px 0 12px;">
      <tr>
        <td style="border-bottom:2px solid #e2e8f0;padding-bottom:10px;">
          <span style="color:#0D2137;font-size:16px;font-weight:700;font-family:Arial,Helvetica,sans-serif;">Versements du jour</span>
          <span style="float:right;background:#0D2137;color:#D4A017;font-size:11px;font-family:Arial,Helvetica,sans-serif;font-weight:700;padding:3px 10px;border-radius:20px;">
            ${confirmedCount}/${handovers.length} confirmés
          </span>
        </td>
      </tr>
    </table>

    <!-- Table -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
           style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
      <thead>
        <tr style="background:#0D2137;">
          <th style="padding:10px 14px;text-align:left;color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Collecteur</th>
          <th style="padding:10px 14px;text-align:right;color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Attendu</th>
          <th style="padding:10px 14px;text-align:right;color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Reçu</th>
          <th style="padding:10px 14px;text-align:right;color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Écart</th>
          <th style="padding:10px 14px;text-align:center;color:#94a3b8;font-size:11px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;font-weight:600;">Statut</th>
        </tr>
      </thead>
      <tbody>
        ${handoverRows}
      </tbody>
      <tfoot>
        <tr style="background:#f8fafc;">
          <td style="padding:10px 14px;font-size:13px;font-weight:700;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">Total</td>
          <td style="padding:10px 14px;font-size:13px;font-weight:700;font-family:Arial,Helvetica,sans-serif;color:#0f172a;text-align:right;">${handovers.reduce((s, h) => s + h.expectedAmount, 0).toLocaleString('fr-FR')}</td>
          <td style="padding:10px 14px;font-size:13px;font-weight:700;font-family:Arial,Helvetica,sans-serif;color:#0f172a;text-align:right;">${handovers.reduce((s, h) => s + (h.receivedAmount ?? 0), 0).toLocaleString('fr-FR')}</td>
          <td colspan="2"></td>
        </tr>
      </tfoot>
    </table>` : `
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-top:32px;">
      <tr>
        <td style="background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;padding:24px;text-align:center;">
          <p style="color:#94a3b8;font-size:14px;font-family:Arial,Helvetica,sans-serif;margin:0;">Aucun versement enregistré aujourd'hui.</p>
        </td>
      </tr>
    </table>`

  const alertSection = (pendingVoids > 0 || pendingHandovers > 0) ? `
    <!-- Alerts section -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-top:28px;">
      <tr>
        <td style="background:#fef2f2;border:1px solid #fecaca;border-left:5px solid #dc2626;border-radius:0 8px 8px 0;padding:16px 20px;">
          <div style="color:#dc2626;font-size:14px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin-bottom:8px;">Points d'attention</div>
          ${pendingVoids > 0 ? `<p style="color:#7f1d1d;font-size:13px;font-family:Arial,Helvetica,sans-serif;margin:0 0 4px 0;">• ${pendingVoids} demande${pendingVoids > 1 ? 's' : ''} d'annulation en attente d'approbation</p>` : ''}
          ${pendingHandovers > 0 ? `<p style="color:#7f1d1d;font-size:13px;font-family:Arial,Helvetica,sans-serif;margin:0;">• ${pendingHandovers} versement${pendingHandovers > 1 ? 's' : ''} non confirmé${pendingHandovers > 1 ? 's' : ''}</p>` : ''}
        </td>
      </tr>
    </table>` : ''

  const content = `
    <!-- Report title -->
    <h2 style="color:#0D2137;font-size:22px;font-weight:700;font-family:Arial,Helvetica,sans-serif;margin:0 0 4px 0;">Rapport quotidien</h2>
    <p style="color:#64748b;font-size:14px;font-family:Arial,Helvetica,sans-serif;margin:0 0 28px 0;text-transform:capitalize;">${date}</p>

    <!-- KPI cards (2×2 grid via tables) -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:12px;">
      <tr>
        ${statCard('Total encaissé', `${collected.toLocaleString('fr-FR')} F`, `${collectionsCount} encaissement${collectionsCount !== 1 ? 's' : ''}`, '#D4A017')}
        ${statCard('Total versé', `${versed.toLocaleString('fr-FR')} F`, `${versedsCount} versement${versedsCount !== 1 ? 's' : ''}`, '#1e40af')}
      </tr>
    </table>
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:24px;">
      <tr>
        ${statCard('Collecteurs actifs', `${activeCollectors}`, 'ce jour', '#0D2137')}
        ${statCard('Versements confirmés', `${confirmedCount}/${handovers.length}`, 'sur le total', '#16a34a')}
      </tr>
    </table>

    <!-- Gap summary -->
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:4px;">
      <tr>
        <td style="background:${gapBg};border:1px solid #e2e8f0;border-left:5px solid ${gapBorder};border-radius:0 8px 8px 0;padding:16px 20px;">
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr>
              <td>
                <div style="color:#475569;font-size:12px;font-family:Arial,Helvetica,sans-serif;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:4px;">Écart encaissé / versé</div>
                <div style="color:${gapColor};font-size:24px;font-weight:800;font-family:Arial,Helvetica,sans-serif;">${gapFormatted} CFA</div>
              </td>
              <td style="text-align:right;vertical-align:middle;">
                <span style="background:${gapColor};color:#ffffff;font-size:12px;font-family:Arial,Helvetica,sans-serif;font-weight:700;padding:5px 14px;border-radius:20px;">${gapLabel}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${handoverSection}
    ${alertSection}`

  await transporter.sendMail({
    from: FROM,
    to: ADMIN_EMAIL,
    subject: `Rapport quotidien Prospera — ${date}`,
    html: wrapEmail(`Rapport quotidien — ${date}`, content, 'Rapport automatique'),
  })
}
