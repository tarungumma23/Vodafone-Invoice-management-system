import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { Shell } from '@/components/layout/Shell';
import { useGetSession } from '@workspace/api-client-react';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';

// Placeholders for all pages - to be implemented
import Login from '@/pages/login';
import AccessDenied from '@/pages/access-denied';
import Cockpit from '@/pages/cockpit';
import MyWork from '@/pages/my-work';
import Uploads from '@/pages/uploads/index';
import Mappings from '@/pages/mappings/index';
import MappingDetail from '@/pages/mappings/detail';
import Validation from '@/pages/validation/index';
import ValidationDetail from '@/pages/validation/detail';
import Invoices from '@/pages/invoices/index';
import InvoiceDetail from '@/pages/invoices/detail';
import ReconciliationDetail from '@/pages/reconciliation/detail';
import Exceptions from '@/pages/exceptions/index';
import ExceptionDetail from '@/pages/exceptions/detail';
import Disputes from '@/pages/disputes/index';
import DisputeNew from '@/pages/disputes/new';
import DisputeDetail from '@/pages/disputes/detail';
import Recoveries from '@/pages/recoveries/index';
import Sites from '@/pages/sites/index';
import SiteDetail from '@/pages/sites/detail';
import Suppliers from '@/pages/suppliers/index';
import SupplierDetail from '@/pages/suppliers/detail';
import Rules from '@/pages/rules/index';
import RuleDetail from '@/pages/rules/detail';
import Traceability from '@/pages/traceability/index';
import Admin from '@/pages/admin/index';
import Audit from '@/pages/audit/index';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false, // Turn off retries for faster dev experience
      refetchOnWindowFocus: false,
    },
  },
});

function AuthWrapper({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { data: session, isLoading, error } = useGetSession();

  const onLogin = location === '/login';
  const noSession = !isLoading && (!session || !!error);
  const rootRedirect = !isLoading && !!session && !error && location === '/';

  // Redirects must happen in an effect, not during render. This hook must run
  // on every render (before any early return) to keep the hook order stable.
  useEffect(() => {
    if (onLogin) return;
    if (noSession) {
      setLocation('/login');
    } else if (rootRedirect) {
      setLocation(session?.defaultRoute || '/cockpit', { replace: true });
    }
  }, [onLogin, noSession, rootRedirect, session, setLocation]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-sm text-muted-foreground font-medium animate-pulse">Loading I&B Intelligence...</p>
      </div>
    );
  }

  // The login screen (SC-01) doubles as the persona switcher in this demo,
  // so it always renders bare — even when a session already exists.
  if (onLogin) {
    return <>{children}</>;
  }

  // Render nothing while a redirect (to /login or the default route) is in flight
  if (noSession || rootRedirect) {
    return null;
  }

  // Access denied check - simplistic check based on scopes, in reality should be per route
  // We'll let individual pages handle their own authz based on session.scopes.allowedRoutes
  
  return <Shell>{children}</Shell>;
}

function Router() {
  return (
    <AuthWrapper>
      <Switch>
        <Route path="/login" component={Login} />
        <Route path="/access-denied" component={AccessDenied} />
        <Route path="/cockpit" component={Cockpit} />
        <Route path="/my-work" component={MyWork} />
        
        <Route path="/uploads" component={Uploads} />
        <Route path="/mappings" component={Mappings} />
        <Route path="/mappings/:uploadId" component={MappingDetail} />
        <Route path="/validation" component={Validation} />
        <Route path="/validation/:documentId" component={ValidationDetail} />
        
        <Route path="/invoices" component={Invoices} />
        <Route path="/invoices/:invoiceId" component={InvoiceDetail} />
        <Route path="/reconciliation/:invoiceId" component={ReconciliationDetail} />
        
        <Route path="/exceptions" component={Exceptions} />
        <Route path="/exceptions/:exceptionId" component={ExceptionDetail} />
        
        <Route path="/disputes" component={Disputes} />
        <Route path="/disputes/new" component={DisputeNew} />
        <Route path="/disputes/:disputeId" component={DisputeDetail} />
        
        <Route path="/recoveries" component={Recoveries} />
        
        <Route path="/sites" component={Sites} />
        <Route path="/sites/:siteId" component={SiteDetail} />
        
        <Route path="/suppliers" component={Suppliers} />
        <Route path="/suppliers/:supplierId" component={SupplierDetail} />
        
        <Route path="/rules" component={Rules} />
        <Route path="/rules/:ruleId" component={RuleDetail} />
        
        <Route path="/traceability" component={Traceability} />
        <Route path="/admin" component={Admin} />
        <Route path="/audit" component={Audit} />

        <Route path="/">
          {() => {
            // Redirect root to cockpit or default route via AuthWrapper
            return null;
          }}
        </Route>
        <Route component={NotFound} />
      </Switch>
    </AuthWrapper>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;