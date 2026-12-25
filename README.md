# 🎄 Árbol Secreto

Aplicación web *mobile-first* para compartir por WhatsApp. Cada persona crea su arbolito de Navidad y sus amigos le cuelgan adornos con mensajes secretos, con nombre o anónimos. Los mensajes quedan bajo llave hasta el **25 de diciembre**; ese día el dueño los abre y puede descargarlos en un álbum PDF.

<p align="center"><img src="frontend/og.jpg" alt="Árbol Secreto" width="600"></p>

## Funciones

- **Árbol personalizable:** estilo, luces, punta y mensaje de bienvenida.
- **Mensajes secretos:** el servidor no entrega el texto antes de la fecha de apertura, ni siquiera al dueño.
- **Mensajes anónimos con pista:** el dueño puede desbloquear la pista antes de Navidad compartiendo su árbol; desde la apertura ve todas. El nombre de un anónimo nunca se guarda.
- **Sin registro:** el dueño se identifica con una llave privada que se guarda en su navegador y que puede enviarse por WhatsApp a sí mismo.
- **Vista previa en WhatsApp:** cada enlace `/t/{id}` muestra el nombre del árbol y cuántos mensajes tiene.
- **Bucle de reciprocidad:** quien cuelga un adorno recibe la invitación a crear su árbol y gana la Esfera Dorada.
- **Álbum PDF:** desde la apertura, el dueño descarga un PDF tamaño Carta con su árbol y todos sus mensajes. Se genera en su propio navegador.

## Arquitectura

```
Navegador ──► CloudFront ─┬─ /*      → S3 (sitio estático)
                          ├─ /api/*  → API Gateway (HTTP API) → Lambda → DynamoDB
                          └─ /t/*    → Lambda (HTML con Open Graph)
```

- **Serverless y pago por uso:** Lambda (Node.js 22, arm64) y DynamoDB on-demand escalan solos y cuestan centavos con poco tráfico.
- **Un solo dominio:** sin CORS. Las lecturas públicas se cachean unos segundos en CloudFront; las del dueño nunca.
- **Infraestructura como código:** todo está en [`backend/template.yaml`](backend/template.yaml) (AWS SAM).

### API

| Método | Ruta | Quién | Descripción |
|--------|------|-------|-------------|
| `POST` | `/api/trees` | Cualquiera | Crea un árbol y devuelve su llave de dueño |
| `GET` | `/api/trees/{id}` | Cualquiera / dueño | Árbol y adornos; con la llave, también remitentes, pistas y textos (desde la apertura) |
| `PATCH` | `/api/trees/{id}` | Dueño | Cambia la personalización |
| `POST` | `/api/trees/{id}/ornaments` | Cualquiera | Cuelga un adorno |
| `POST` | `/api/trees/{id}/ornaments/{ornamentId}/unlock-hint` | Dueño | Desbloquea la pista de un anónimo |
| `GET` | `/t/{id}` | Cualquiera | La app con etiquetas Open Graph del árbol |

La llave de dueño viaja en el header `x-owner-token`. En la base solo se guarda su hash SHA-256.

## Estructura

```
backend/
  template.yaml        Infraestructura (SAM)
  samconfig.toml       Configuración de despliegue
  src/handlers/        Una Lambda por ruta
  src/lib/             Validación, llaves, DynamoDB y vistas públicas/privadas
  tests/               Pruebas (node --test)
frontend/
  index.html, app.js   Interfaz y lógica
  art.js               Árbol en SVG, nieve y confeti
  album.js             Álbum PDF (html2pdf.js, se carga al usarlo)
  og.jpg               Imagen de vista previa (1200×630)
styles/tailwind.css    Entrada de Tailwind v3
tools/                 Fuente y script para regenerar og.jpg
deploy-frontend.ps1    Compila y sube el frontend a S3
```

## Desarrollo

Requisitos: Node.js 22 o superior.

```bash
npm install                 # Tailwind y html2pdf.js
npm run build               # genera frontend/styles.css y frontend/vendor/
npm run watch:css           # recompila el CSS al guardar

cd backend
npm install
npm test                    # pruebas del backend
```

## Despliegue

Requisitos: [AWS CLI](https://aws.amazon.com/cli/) con credenciales y [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html).

```powershell
cd backend
sam build
sam deploy --guided          # la primera vez; después basta "sam deploy"
cd ..
./deploy-frontend.ps1        # compila, sube a S3 e invalida la caché de CloudFront
```

Tras el primer despliegue, pasa la URL de CloudFront como `PublicSiteUrl` para que las vistas previas de WhatsApp tengan URLs absolutas.

### Parámetros principales

| Parámetro | Por defecto | Descripción |
|-----------|-------------|-------------|
| `UnlockAt` | `2026-12-25T04:00:00Z` | Apertura de los mensajes en UTC (medianoche del 25 en Bolivia) |
| `MaxOrnamentsPerTree` | `100` | Tope de adornos por árbol |
| `PublicSiteUrl` | vacío | URL pública si no hay dominio propio |
| `DomainName`, `CertificateArn`, `HostedZoneId` | vacío | Dominio propio (el certificado ACM debe estar en us-east-1) |
| `EnableWaf` | `false` | WAF con límite de peticiones por IP (solo en us-east-1) |
| `AlertEmail`, `MonthlyBudgetUsd` | vacío, `20` | Alarmas de errores y alerta de presupuesto |

La fecha de cierre del servicio que se muestra a los usuarios está en `SHUTDOWN_AT`, en [`frontend/app.js`](frontend/app.js).
