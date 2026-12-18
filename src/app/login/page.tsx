"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Mail, Sparkles, Eye, EyeOff } from "lucide-react";
import { isSupabaseEnabled } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, demoLogin, isLoading, isAuthenticated } = useAuth();
  const [email, setEmail] = useState("");

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      router.push("/dashboard");
    }
  }, [isAuthenticated, isLoading, router]);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email) {
      setError("Email is required");
      return;
    }

    // Demo mode - just login with email
    if (!isSupabaseEnabled()) {
      demoLogin(email);
      router.push("/dashboard");
      return;
    }

    // Real auth mode
    if (!password) {
      setError("Password is required");
      return;
    }

    const { success, error: signInError } = await signIn(email, password);

    if (success) {
      router.push("/dashboard");
    } else {
      setError(signInError || "Failed to sign in");
    }
  };

  const handleDemoLogin = () => {
    demoLogin("qa-executive@example.com");
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen bg-sidebar flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-white">QA Hub</h1>
          <p className="data mt-2 text-xs text-gray-400">dev · staging · prod</p>
        </div>

        <Card className="border border-gray-800 bg-gray-800/60 shadow-none">
          <CardHeader className="text-center pb-2">
                        <CardTitle className="text-xl text-white">
              Sign in
            </CardTitle>
            <p className="text-gray-400 text-sm mt-1">
              Use your QA Hub account. Executives can also start test runs.
            </p>
          </CardHeader>

          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-gray-300">
                  Email
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 bg-white/10 border-white/10 text-white placeholder:text-gray-500 focus:border-primary"
                  />
                </div>
              </div>

              {isSupabaseEnabled() && (
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-gray-300">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10 pr-10 bg-white/10 border-white/10 text-white placeholder:text-gray-500 focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 focus:outline-none transition-colors"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                className="w-full py-6 font-bold cursor-pointer"
                disabled={isLoading}
              >
                {isLoading ? "Signing in…" : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-gray-500 text-xs mt-6">
          For the QA team and invited reviewers.
        </p>
      </div>
    </div>
  );
}
