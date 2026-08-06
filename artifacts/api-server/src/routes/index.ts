import { Router, type IRouter } from "express";
import healthRouter from "./health";
import { sessionContext } from "../middlewares/context";
import sessionRouter from "./session";
import cockpitRouter from "./cockpit";
import myWorkRouter from "./my-work";
import uploadsRouter from "./uploads";
import mappingsRouter from "./mappings";
import extractionRouter from "./extraction";
import invoicesRouter from "./invoices";
import reconciliationsRouter from "./reconciliations";
import exceptionsRouter from "./exceptions";
import disputesRouter from "./disputes";
import recoveriesRouter from "./recoveries";
import sitesRouter from "./sites";
import suppliersRouter from "./suppliers";
import rulesRouter from "./rules";
import traceabilityRouter from "./traceability";
import adminRouter from "./admin";
import notificationsRouter from "./notifications";

const router: IRouter = Router();

// Liveness probe stays outside the session context.
router.use(healthRouter);

// Every business route runs under the active demo persona.
router.use(sessionContext);
router.use(sessionRouter);
router.use(cockpitRouter);
router.use(myWorkRouter);
router.use(uploadsRouter);
router.use(mappingsRouter);
router.use(extractionRouter);
router.use(invoicesRouter);
router.use(reconciliationsRouter);
router.use(exceptionsRouter);
router.use(disputesRouter);
router.use(recoveriesRouter);
router.use(sitesRouter);
router.use(suppliersRouter);
router.use(rulesRouter);
router.use(traceabilityRouter);
router.use(adminRouter);
router.use(notificationsRouter);

export default router;
