# Mini Fintech

API REST de cuentas virtuales en pesos y pagos internos entre usuarios.

Node.js + TypeScript + Express + PostgreSQL (Prisma).

---

## Cómo correrlo

Requisitos: **Node.js ≥ 22** y **Docker**.

```bash
git clone https://github.com/GuillermoPastoriniRivas/belo-test
cd belo-test
npm install
cp .env.example .env
npm run setup
npm run dev
```

`npm run setup` levanta Postgres en Docker, aplica la migración y siembra 4 usuarios de ejemplo.

La API queda en `http://localhost:3000` y la documentación Swagger en **`http://localhost:3000/docs`**.

> Postgres se expone en el puerto **5433**.

### Tests

```bash
npm test                   
npm run test:integration   
npm run test:all
```

### Otros comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor con recarga en caliente |
| `npm run build` / `npm start` | Compila a `dist/` y corre en producción |
| `npm run typecheck` | Chequeo de tipos |
| `npm run db:studio` | Explorador visual de la base |
| `npm run db:down` | Baja Postgres y borra el volumen |

---

## La API

Documentación interactiva completa en `http://localhost:3000/docs`. Resumen:

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/transactions` | Crea una transacción entre dos usuarios |
| `GET` | `/transactions?userId=…` | Transacciones de un usuario (origen o destino), por fecha |
| `PATCH` | `/transactions/:id/approve` | Confirma una pendiente y mueve los fondos |
| `PATCH` | `/transactions/:id/reject` | Rechaza una pendiente y libera la reserva |
| `GET` | `/transactions/:id` | Detalle con el rastro de auditoría de cada movimiento |
| `POST` | `/users` | Crea un usuario con saldo inicial |
| `GET` | `/users` · `/users/:id` | Consulta de usuarios y saldos |
| `GET` | `/health` | Estado del servicio y de la base |

Los importes viajan como string decimal en pesos (`"60000.00"`).

### Desarrollado por Guillermo Pastorini para el equipo de belo app.