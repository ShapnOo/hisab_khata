import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import swaggerUi from "swagger-ui-express";
import { corsOptions } from "./config/cors.js";
import { env } from "./config/env.js";
import { httpLogger } from "./config/logger.js";
import { generateOpenApiDocument } from "./config/swagger.js";
import { authenticateMiddleware } from "./middleware/authenticate.js";
import { csrfGuardMiddleware } from "./middleware/csrfGuard.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { globalRateLimitMiddleware } from "./middleware/rateLimiter.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import {
  securityHeadersMiddleware,
  swaggerCspOverrideMiddleware,
} from "./middleware/securityHeaders.js";
import { auditLogsRouter } from "./modules/audit-logs/audit.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { brandsRouter } from "./modules/brands/brands.routes.js";
import { categoriesRouter } from "./modules/categories/categories.routes.js";
import { billSubmissionsRouter } from "./modules/bill-submissions/billSubmissions.routes.js";
import { customerPaymentsRouter } from "./modules/customer-payments/customerPayments.routes.js";
import { customersRouter } from "./modules/customers/customers.routes.js";
import { expensesRouter } from "./modules/expenses/expenses.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { productsRouter } from "./modules/products/products.routes.js";
import { profitPaymentsRouter } from "./modules/profit-payments/profitPayments.routes.js";
import { purchasesRouter } from "./modules/purchases/purchases.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { rolesRouter } from "./modules/roles/roles.routes.js";
import { salesRouter } from "./modules/sales/sales.routes.js";
import { stockMovementsRouter } from "./modules/stock-movements/stockMovements.routes.js";
import { supplierPaymentsRouter } from "./modules/supplier-payments/supplierPayments.routes.js";
import { suppliersRouter } from "./modules/suppliers/suppliers.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(requestIdMiddleware);
  app.use(httpLogger);
  app.use(...securityHeadersMiddleware());
  app.use(cors(corsOptions));
  app.use(globalRateLimitMiddleware);
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(csrfGuardMiddleware);

  // Versioned REST API routes
  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/roles", rolesRouter);
  app.use("/api/v1/brands", brandsRouter);
  app.use("/api/v1/categories", categoriesRouter);
  app.use("/api/v1/products", productsRouter);
  app.use("/api/v1/suppliers", suppliersRouter);
  app.use("/api/v1/purchases", purchasesRouter);
  app.use("/api/v1/bill-submissions", billSubmissionsRouter);
  app.use("/api/v1/supplier-payments", supplierPaymentsRouter);
  app.use("/api/v1/profit-payments", profitPaymentsRouter);
  app.use("/api/v1/customers", customersRouter);
  app.use("/api/v1/customer-payments", customerPaymentsRouter);
  app.use("/api/v1/expenses", expensesRouter);
  app.use("/api/v1/sales", salesRouter);
  app.use("/api/v1/reports", reportsRouter);
  app.use("/api/v1/stock-movements", stockMovementsRouter);
  app.use("/api/v1/audit-logs", auditLogsRouter);

  // OpenAPI / Swagger UI (disabled by default in production; authenticated if enabled)
  if (env.ENABLE_SWAGGER) {
    const openApiDoc = generateOpenApiDocument();
    const docsAuth = env.isProduction ? [authenticateMiddleware] : [];
    app.get("/api-docs.json", ...docsAuth, (_req, res) => {
      res.json(openApiDoc);
    });
    app.use(
      "/api-docs",
      ...docsAuth,
      swaggerCspOverrideMiddleware(),
      swaggerUi.serve,
      swaggerUi.setup(openApiDoc, {
        swaggerOptions: {
          persistAuthorization: true,
          withCredentials: true,
        },
      }),
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
