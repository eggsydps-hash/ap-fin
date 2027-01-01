import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await getSession();
  if (session) {
    redirect("/");
  }

  const params = await searchParams;
  const nextPath = typeof params.next === "string" ? params.next : "/";

  return (
    <main className="flex min-h-screen items-center justify-center bg-sidebar px-4 py-12">
      <div className="w-full max-w-[380px] rounded-2xl border border-border bg-background p-7">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold tracking-tight text-foreground">
              AP Fin
            </h1>
            <p className="text-[12px] text-muted">
              Private freelance income dashboard
            </p>
          </div>
        </div>

        <LoginForm nextPath={nextPath} />

        <p className="mt-6 text-center text-[12px] text-muted">
          Single-user private workspace. Protected by signed session cookie.
        </p>
      </div>
    </main>
  );
}
