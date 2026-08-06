import { useState } from "react";
import { useGetSession, useSetPersona, Persona } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Shield, ArrowRight, ShieldCheck, UserCircle, Briefcase, FileSpreadsheet, Lock } from "lucide-react";

export default function Login() {
  const [, setLocation] = useLocation();
  const { data: session } = useGetSession();
  const setPersona = useSetPersona();
  const [isLoggingIn, setIsLoggingIn] = useState<string | null>(null);

  const handlePersonaSelect = async (persona: Persona) => {
    setIsLoggingIn(persona);
    try {
      const result = await setPersona.mutateAsync({ data: { persona } });
      setLocation(result.defaultRoute);
    } catch (error) {
      console.error("Login failed", error);
      setIsLoggingIn(null);
    }
  };

  // Pre-defined fallback personas if API isn't ready
  const availablePersonas = session?.availablePersonas || [
    { persona: Persona.EXECUTIVE, label: "Executive", description: "View cockpit and KPIs", defaultRoute: "/cockpit", scopeNote: "Read-only globally" },
    { persona: Persona.MARKET_MANAGER, label: "Market Manager", description: "Manage exceptions and work", defaultRoute: "/my-work", scopeNote: "Market bounded" },
    { persona: Persona.VALIDATOR, label: "Validator", description: "Process OCR and mappings", defaultRoute: "/my-work", scopeNote: "Market bounded" },
    { persona: Persona.ANALYST, label: "Analyst", description: "Reconcile invoices and rules", defaultRoute: "/invoices", scopeNote: "Market bounded" },
    { persona: Persona.FINANCE, label: "Finance", description: "Manage disputes and recoveries", defaultRoute: "/disputes", scopeNote: "Global access" },
    { persona: Persona.ADMIN, label: "Administrator", description: "System configuration", defaultRoute: "/admin", scopeNote: "Superuser" }
  ];

  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-background">
      {/* Brand Panel */}
      <div className="md:w-5/12 lg:w-1/3 bg-zinc-900 text-white p-8 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/20 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/3" />
        <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-primary/10 rounded-full blur-[80px] translate-y-1/3 -translate-x-1/4" />
        
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-16">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="16" cy="16" r="16" fill="#E60000"/>
              <path d="M12.5 21C14.433 21 16 19.433 16 17.5C16 15.567 14.433 14 12.5 14C11.9696 14 11.4667 14.1176 11.018 14.3235C11.6667 12.0882 13 11 16 11V9C12 9 9 11.5 9 16.5C9 18.9853 10.567 21 12.5 21Z" fill="white"/>
              <path d="M21.5 21C23.433 21 25 19.433 25 17.5C25 15.567 23.433 14 21.5 14C20.9696 14 20.4667 14.1176 20.018 14.3235C20.6667 12.0882 22 11 25 11V9C21 9 18 11.5 18 16.5C18 18.9853 19.567 21 21.5 21Z" fill="white"/>
            </svg>
            <span className="text-xl font-bold tracking-tight">I&B</span>
          </div>
          
          <h1 className="text-4xl font-bold mb-4 tracking-tight">Energy Spend<br />Intelligence</h1>
          <p className="text-zinc-400 text-lg max-w-sm mb-8 leading-relaxed">
            Ingest, validate, and reconcile enterprise energy invoices globally. 
            Automated intelligence to recover value and enforce business rules.
          </p>
          
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/20 text-primary border border-primary/30 text-sm font-medium">
            <ShieldCheck className="w-4 h-4" />
            Vodafone Enterprise SSO
          </div>
        </div>
        
        <div className="relative z-10 text-xs text-zinc-500 space-y-2">
          <p className="flex items-center gap-1"><Lock className="w-3 h-3" /> INTERNAL CLASSIFICATION: C3 CONFIDENTIAL</p>
          <p>© {new Date().getFullYear()} Vodafone Group. All rights reserved.</p>
        </div>
      </div>

      {/* Persona Chooser */}
      <div className="flex-1 p-8 md:p-12 lg:p-24 overflow-y-auto">
        <div className="max-w-2xl mx-auto">
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-foreground">Sign in to I&B</h2>
            <p className="text-muted-foreground mt-1">Select a persona to enter the application environment.</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {availablePersonas.map((p) => (
              <Card 
                key={p.persona} 
                className={`cursor-pointer transition-all hover:border-primary/50 hover:shadow-md ${isLoggingIn === p.persona ? 'ring-2 ring-primary border-primary' : ''}`}
                onClick={() => handlePersonaSelect(p.persona)}
              >
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex justify-between items-center">
                    {p.label}
                    <ArrowRight className={`w-4 h-4 ${isLoggingIn === p.persona ? 'text-primary animate-pulse' : 'text-muted-foreground opacity-0'}`} />
                  </CardTitle>
                  <CardDescription>{p.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-xs px-2 py-1 bg-muted rounded inline-flex items-center text-muted-foreground font-mono">
                    <Shield className="w-3 h-3 mr-1" />
                    {p.scopeNote}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-12 p-4 bg-blue-50 border border-blue-100 rounded-lg text-sm text-blue-800">
            <p className="font-medium flex items-center mb-1">
              <UserCircle className="w-4 h-4 mr-2" />
              Demo Environment
            </p>
            <p className="opacity-90">
              In the production environment, authentication is handled transparently via Vodafone SSO. 
              This persona selector is provided for demonstration and testing purposes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}