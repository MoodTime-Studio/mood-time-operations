import { auth } from "@/auth";
import { LoginView } from "@/components/login-view";
import { DashboardClient } from "@/components/dashboard-client";

export default async function Home() {
  const session = await auth();

  if (!session) {
    return <LoginView />;
  }

  return <DashboardClient />;
}
