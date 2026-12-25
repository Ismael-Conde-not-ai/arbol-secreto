# 🎄 Árbol Secreto — Guía técnica y de despliegue (AWS SAM)

**Árbol Secreto** es una aplicación web *mobile-first* pensada para WhatsApp. Cada persona crea un árbol de Navidad, sus amigos cuelgan adornos con mensajes secretos (normales o anónimos con pista) y el dueño los abre el **25 de diciembre**.

```
.
├── backend/                 API serverless (SAM)
│   ├── template.yaml        Toda la infraestructura
│   ├── samconfig.toml       Entornos dev / prod
│   ├── src/handlers/        Una Lambda por endpoint
│   ├── src/lib/             Validación, tokens, acceso a DynamoDB, vistas
│   └── tests/               Pruebas (node --test)
├── frontend/                index.html + app.js + art.js + album.js; styles.css y vendor/ se generan con `npm run build`
├── styles/tailwind.css      Entrada de Tailwind v3 (tailwind.config.cjs en la raíz)
├── deploy-frontend.ps1      Sube frontend/ al bucket del stack
└── tools/                   og-image.html + render-og.ps1 (genera frontend/og.jpg)
```

---

## 🚀 Mecánicas virales

- **Prueba social:** el banner muestra cuántos amigos dejaron un mensaje.
- **Bucle de reciprocidad:** quien cuelga un adorno recibe la invitación a crear su árbol y gana la **Esfera Dorada**. El servidor la otorga solo si el árbol de origen existe.
- **Pistas FOMO:** los mensajes anónimos ocultan una pista que el dueño desbloquea al compartir su árbol por WhatsApp.
- **Sin login:** el dueño se identifica con una llave privada (ver *Seguridad*).
- **Álbum PDF:** desde la apertura, el dueño descarga un PDF tamaño Carta con su árbol y todos los mensajes (`frontend/album.js`, html2pdf.js cargado solo al tocar el botón). Se arma en su navegador; los mensajes no pasan por otro servidor.
- **Vista previa en WhatsApp:** `/t/{treeId}` devuelve la app con etiquetas Open Graph del árbol ("El árbol de Valeria ya tiene 14 mensajes secretos 🎄").

---

## ☁ Arquitectura

```
[Usuario / WhatsApp]
        │
        ▼
[CloudFront] ──(WAF opcional)
   ├─ /*        → S3 (frontend estático, acceso solo por OAC)
   ├─ /t/*      → API Gateway → Lambda sharePage (HTML + Open Graph)
   └─ /api/*    → API Gateway (HTTP API) → Lambdas → DynamoDB (on-demand)
```

Todo sale por un solo dominio, así que no hay CORS. Las respuestas públicas de lectura se cachean 15 s en CloudFront; las del dueño nunca se cachean (la caché separa por el header `x-owner-token`).

### Modelo de datos (tabla única `PK` / `SK`)

| `PK` | `SK` | Atributos |
|------|------|-----------|
| `TREE#valeria-92a1c3d4` | `META` | `ownerName`, `ownerTokenHash`, `welcomeMsg`, `treeStyle`, `lightsColor`, `topper`, `hasGoldenSphere`, `ornamentCount`, `createdAt` |
| `TREE#valeria-92a1c3d4` | `ORN#<epoch-ms>-<hex>` | `emoji`, `sender`, `anonymous`, `hint`, `hintUnlocked`, `text`, `x`, `y`, `isGolden` |

El contador y el adorno se escriben en una transacción, y el tope por árbol (`MaxOrnamentsPerTree`, 100 por defecto) se verifica con una condición en la misma escritura.

### Endpoints

| Método | Ruta | Quién | Descripción |
|--------|------|-------|-------------|
| `POST` | `/api/trees` | Cualquiera | Crea el árbol. Devuelve `treeId` y `ownerToken` (única vez que se ve). Acepta `referrer` para la Esfera Dorada. |
| `GET` | `/api/trees/{treeId}` | Cualquiera / dueño | Con `x-owner-token` válido: remitentes, pistas desbloqueadas y, desde la fecha de apertura, los textos. Sin token: solo emoji y posición. |
| `PATCH` | `/api/trees/{treeId}` | Dueño | Cambia nombre, mensaje, estilo, luces o punta. |
| `POST` | `/api/trees/{treeId}/ornaments` | Cualquiera | Cuelga un adorno. |
| `POST` | `/api/trees/{treeId}/ornaments/{id}/unlock-hint` | Dueño | Desbloquea la pista de un adorno anónimo. |
| `GET` | `/t/{treeId}` | Cualquiera | La app con Open Graph (la usan los enlaces compartidos). |

### Seguridad

- **Bloqueo del 25 de diciembre:** lo decide el servidor (`UnlockAt`). Antes de esa fecha el texto no sale de DynamoDB hacia el cliente, ni siquiera para el dueño. Desde la apertura, el dueño recibe también todas las pistas de los anónimos.
- **Llave de dueño:** 192 bits aleatorios; en la base solo se guarda su hash SHA-256 y se compara en tiempo constante. El enlace de la llave usa el fragmento (`/t/<id>#k=<llave>`), que el navegador no envía a servidores ni a los registros de CloudFront. **Quien pierda la llave pierde acceso a sus mensajes** (no hay recuperación sin login).
- **Anonimato:** el remitente de un mensaje anónimo no se guarda ni se devuelve. Nadie lo ve, tampoco el dueño.
- **Entradas:** todo se valida y se recorta en el servidor (longitudes, emojis y estilos en lista cerrada, cuerpo máximo 4 KB). El frontend escapa todo texto antes de insertarlo en el HTML.
- **Mínimo privilegio:** cada Lambda tiene solo las acciones de DynamoDB que usa. El bucket es privado y solo CloudFront lo lee.
- **Abuso:** límite de la API (100 req/s, 10 req/s para crear árboles) y, con `EnableWaf=true`, límite por IP en WAF (1000 peticiones / 5 min y 20 creaciones de árbol / 5 min).

---

## 🛠 Despliegue

Para trabajar en el diseño: `npm run watch:css` recompila `frontend/styles.css` al guardar.

Requisitos: [AWS CLI](https://aws.amazon.com/cli/) con credenciales, [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html) y Node 22.

```powershell
# 1. Pruebas y validación
cd backend
npm install
npm test
sam validate --lint

# 2. Entorno de pruebas (dev, sin WAF, en us-east-2)
sam build
sam deploy --guided          # la primera vez; después basta "sam deploy"

# 3. Subir el frontend (compila Tailwind y sube a S3)
cd ..
npm install
./deploy-frontend.ps1        # imprime la URL de CloudFront
```

El stack vive en **us-east-2**, porque la política de la organización (SCP) de la cuenta bloquea CloudFormation en las demás regiones. Dos funciones exigen us-east-1 y hoy no están disponibles: el WAF para CloudFront (`EnableWaf=true`) y el certificado ACM del dominio propio. Para usarlas hay que pedir al administrador de la organización que permita us-east-1 (al menos ACM, WAF y CloudFormation).

Entorno `dev` desplegado: https://d1i4lkdg59t06p.cloudfront.net

### Producción con dominio propio

1. En ACM (us-east-1) solicita un certificado para tu dominio y valídalo.
2. Despliega:

```powershell
cd backend
sam build
sam deploy --config-env prod --parameter-overrides `
  "Stage=prod EnableWaf=true DomainName=arbolsecreto.app CertificateArn=arn:aws:acm:us-east-1:... HostedZoneId=Z... AlertEmail=tu@correo.com"
./../deploy-frontend.ps1 -StackName arbol-secreto-prod
```

Sin dominio propio, pasa `PublicSiteUrl=https://<CloudFrontDomain>` tras el primer despliegue para que la vista previa de WhatsApp tenga URLs absolutas. Sin `HostedZoneId`, crea tú el registro CNAME/ALIAS hacia el valor `CloudFrontDomain` de las salidas del stack.

Con `AlertEmail` se crean alarmas (errores 5xx y 4xx de la API) y un presupuesto mensual (`MonthlyBudgetUsd`, 20 USD por defecto) con avisos al 80 % y por pronóstico. AWS pide confirmar la suscripción por correo.

### Parámetros útiles

| Parámetro | Por defecto | Para qué |
|-----------|-------------|----------|
| `UnlockAt` | `2026-12-25T04:00:00Z` | Momento en que se abren los mensajes, en UTC. El valor por defecto es la medianoche del 25 en Bolivia (UTC-4, sin horario de verano). Para probar el desbloqueo en `dev`, pon una fecha pasada. |
| `MaxOrnamentsPerTree` | `100` | Tope de adornos por árbol. |
| `EnableWaf` | `false` | WAF con límites por IP (≈ 7-8 USD/mes). |
| `WafRateLimit` / `WafCreateTreeRateLimit` | `1000` / `20` | Peticiones por IP en 5 min. Ojo con redes móviles que comparten IP. |

---

## 📈 Cómo escala

| Si crece… | Qué ocurre |
|-----------|-----------|
| Visitas al árbol | CloudFront sirve el frontend y cachea las lecturas públicas. |
| Escrituras | Lambda y DynamoDB on-demand escalan solos. Cada árbol es una partición propia; un árbol viral queda limitado a 100 adornos. |
| Concurrencia de Lambda | El límite por defecto es 1000 por cuenta. Si esperas más, pide un aumento en Service Quotas antes de diciembre. |
| Picos de DynamoDB | On-demand admite el doble de tu pico previo al instante. Si esperas un salto brusco, haz una prueba de carga antes para calentarla. |

Costo con ~100 usuarios: dentro de la capa gratuita o centavos (más ≈ 7-8 USD/mes si activas WAF y 0,50 USD/mes por la zona de Route 53).

---

## ⚠️ Pendiente antes de lanzar

- **Prueba de carga** (k6 o Artillery) contra `dev` antes de compartir el enlace.
- **La tabla de DynamoDB se conserva** si borras el stack (`DeletionPolicy: Retain`), para no perder mensajes por accidente.

## 💡 Mejoras futuras

- Árboles de grupo (un `treeId` compartido para cursos, oficinas o familias).
- Avisos por WhatsApp Cloud API al llegar al adorno #5, #10 y el 25 de diciembre.
- Imagen real 9:16 con `html2canvas` para el *Wrapped* y la tarjeta de respuesta.
