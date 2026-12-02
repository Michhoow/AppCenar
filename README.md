# AppCenar · ApiCenar

Plataforma de pedidos a domicilio (proyecto final ITLA) construida con **Node.js + Express** bajo el patrón **MVC**, con **MongoDB (Mongoose)** para persistencia. Incluye:

- **AppCenar (web)**: vistas Handlebars + Bootstrap con sesiones, para los 4 roles (cliente, comercio, delivery y administrador).
- **ApiCenar (API REST)**: autenticación JWT Bearer, documentada con Swagger en `/api-docs`.

Ambas partes comparten modelos y servicios (la lógica de negocio vive en `services/`).

## Credenciales

| Rol | Usuario | Contraseña |
| --- | --- | --- |
| Administrador por defecto (no modificable) | `admin` (o `admin@appcenar.com`) | `Admin123!` |

Con `SEED_DEMO=true` también se crean datos de demostración: `cliente / Cliente123!`, `delivery / Delivery123!`, y los comercios `pizzeria`, `burgerhouse`, `supermercado`, `farmacia` con la contraseña `Comercio123!`.

> La contraseña del admin por defecto se puede cambiar con la variable `DEFAULT_ADMIN_PASSWORD` **antes** del primer arranque.

## Stack y requerimientos técnicos

| Requerimiento | Implementación |
| --- | --- |
| MVC con Express | `models/`, `views/`, `controllers/web` y `controllers/api`, `routes/` |
| Persistencia | MongoDB con Mongoose |
| Bootstrap | Bootstrap 5.3 + Bootstrap Icons (servidos localmente desde `node_modules`) |
| Handlebars con layout base | `express-handlebars`, `views/layouts/layout.hbs` |
| Entornos | `dotenv` + `cross-env`: `.env.development`, `.env.qa` (bases distintas) y variables de Railway en producción |
| Correos | Nodemailer (`config/mailer.js`): SMTP, API de Brevo o consola |
| Archivos | Multer (`config/multer.js`), valida tipo y tamaño; las imágenes se guardan en MongoDB y se sirven en `/files/:id` |
| Validación | `express-validator` (`validators/index.js`) + middleware `validateWeb` / `validateApi` |
| Control de acceso web | Sesión validada en cada solicitud (`middlewares/webAuth.js`), con rol por sección |
| Control de acceso API | JWT Bearer (`middlewares/apiAuth.js`): 401 sin token o con token inválido, 403 si el rol no corresponde |
| Swagger | `/api-docs` (spec en `config/swagger.js`) |

## Estructura

```
app.js / server.js        Configuración de Express y arranque
config/                   env, db, mailer, multer, swagger
models/                   User, Role, Commerce, CommerceType, Category, Product, Address, Favorite, Order, Configuration, File
services/                 Lógica de negocio compartida (auth, pedidos, cascada, configuración, dashboard, seed…)
controllers/web|api/      Controladores de la web y del API
routes/web|api/           Rutas
middlewares/              Sesión, JWT, validación, errores
validators/               Reglas de express-validator
views/                    Handlebars (layout, partials y una carpeta por rol)
public/                   CSS, JS e imágenes
scripts/seed-demo.js      Datos de demostración
tests/e2e.js              Prueba end-to-end de la web y del API
```

## Ejecutar en local

Requisitos: Node 18+ y MongoDB (local, Docker o Atlas).

```bash
npm install
# MongoDB local con Docker (opcional):
docker run -d --name appcenar-mongo -p 27017:27017 mongo:7

npm run dev      # development → base appcenar_dev, puerto 3000
npm run qa       # qa          → base appcenar_qa,  puerto 3001
```

- Web: http://localhost:3000
- Swagger: http://localhost:3000/api-docs

Con `MAIL_PROVIDER=console` los enlaces de activación y de cambio de contraseña se imprimen en la terminal.

### Pruebas

```bash
MONGO_URI=mongodb://127.0.0.1:27017/appcenar_test npm run test:e2e
```

Recorre los flujos de los 4 roles, tanto en la web como en el API: registro, activación, pedidos, asignación, completado, cascada, etc.

## Deploy en Railway

1. Sube el repositorio a GitHub.
2. En Railway: **New Project → Deploy from GitHub repo**.
3. En el mismo proyecto: **+ New → Database → MongoDB**.
4. En el servicio de la app, pestaña **Variables**:
   - `MONGO_URL` = `${{MongoDB.MONGO_URL}}` (variable de referencia; también se acepta `MONGO_URI`)
   - `SESSION_SECRET` y `JWT_SECRET` = cadenas largas aleatorias
   - `SEED_DEMO` = `true` (opcional, crea los datos de demo la primera vez)
   - `MAIL_PROVIDER`, `MAIL_FROM` y `BREVO_API_KEY` (ver abajo)
5. **Settings → Networking → Generate Domain**. Railway expone `RAILWAY_PUBLIC_DOMAIN` y la app la usa para los enlaces de los correos. Si usas un dominio propio, define `APP_URL`.

`npm start` ejecuta `cross-env NODE_ENV=production node server.js`. El healthcheck está en `/health`.

### Correos en Railway

Railway bloquea el SMTP saliente en los planes Free, Trial y Hobby. Para eso existe el transporte `brevo` de Nodemailer, que envía por la API HTTPS de Brevo:

1. Crea una cuenta gratuita en [brevo.com](https://www.brevo.com) y verifica un remitente (puede ser tu Gmail).
2. Genera una API key en **SMTP & API → API Keys**.
3. En Railway: `MAIL_PROVIDER=brevo`, `BREVO_API_KEY=<tu key>` y `MAIL_FROM=AppCenar <tu_remitente_verificado@gmail.com>`.

Si el correo falla, el registro no se cae: el error queda en los logs y un administrador puede activar al usuario desde los listados.

## Reglas de negocio destacadas

- `userName` y `email` son únicos en todo el sistema. Los usuarios nuevos se crean inactivos y se activan con un token de un solo uso.
- Un pedido solo admite productos de un comercio. Fórmula: `total = subtotal × (ITBIS / 100) + subtotal`, con el ITBIS vigente en la configuración.
- Al asignar un pedido, se toma el primer delivery activo y disponible: el pedido pasa a *En proceso* y el delivery a *Ocupado*. Al completarlo, el delivery vuelve a quedar disponible.
- El delivery deja de ver la dirección de entrega cuando el pedido está completado.
- El admin autenticado no puede editarse ni inactivarse a sí mismo, y el admin por defecto no puede ser modificado por nadie.
- Al eliminar un tipo de comercio se borran en cascada sus comercios (con sus usuarios), categorías, productos, pedidos y favoritos.
- Todos los listados del API aceptan `page`, `pageSize`, `search`, `sortBy`, `sortDirection` y filtros por campo.

---
J. Michael Martinez Almonte · 2024-2440 · ITLA
