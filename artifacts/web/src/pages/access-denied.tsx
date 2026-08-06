import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertOctagon, ArrowLeft, LogOut } from "lucide-react";
import { useGetSession } from "@workspace/api-client-react";

export default function AccessDenied() {
  const { data: session } = useGetSession();
  const correlationId = `ERR-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-zinc-50 p-4">
      <Card className="w-full max-w-md shadow-lg border-red-100">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
            <AlertOctagon className="h-6 w-6 text-red-600" />
          </div>
          <CardTitle className="text-2xl font-bold">Access Denied</CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4 pt-2">
          <p className="text-muted-foreground">
            You do not have the required permissions to access this screen.
          </p>
          
          <div className="bg-muted p-4 rounded-md text-left text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Current Persona:</span>
              <span className="font-mono font-medium">{session?.personaLabel || "Unknown"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Correlation ID:</span>
              <span className="font-mono text-zinc-500">{correlationId}</span>
            </div>
          </div>
          
          <p className="text-xs text-muted-foreground">
            If you believe this is an error, please contact IT Support and provide the Correlation ID above.
          </p>
        </CardContent>
        <CardFooter className="flex flex-col sm:flex-row gap-3 pt-6 border-t bg-zinc-50/50 rounded-b-xl">
          <Button variant="outline" className="w-full" asChild>
            <Link href={session?.defaultRoute || "/"}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Return Home
            </Link>
          </Button>
          <Button variant="default" className="w-full bg-zinc-900 hover:bg-zinc-800" asChild>
            <Link href="/login">
              <LogOut className="mr-2 h-4 w-4" />
              Switch Persona
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}