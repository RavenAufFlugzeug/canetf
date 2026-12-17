"use client";

import Link from "next/link";
import { useActionState } from "react";
import { changePassword } from "@/app/actions/auth";
import { button, field as fieldLook } from "@/lib/ui";

const fields = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password", hint: "At least 8 characters." },
  { name: "confirmPassword", label: "Confirm new password", autoComplete: "new-password" },
] as const;

export default function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);

  return (
    <form action={action} className="mt-4 space-y-4" noValidate>
      {fields.map((field) => {
        const error = state?.errors?.[field.name];
        const hint = "hint" in field ? field.hint : undefined;

        return (
          <div key={field.name}>
            <label htmlFor={field.name} className="block text-sm font-medium text-ink-body">
              {field.label}
            </label>
            <input
              id={field.name}
              name={field.name}
              type="password"
              autoComplete={field.autoComplete}
              required
              aria-invalid={Boolean(error)}
              aria-describedby={error || hint ? `${field.name}-note` : undefined}
              className={`mt-1 w-full ${fieldLook("lg")}`}
            />
            {(error || hint) && (
              <p
                id={`${field.name}-note`}
                className={`mt-1 text-sm ${error ? "text-negative" : "text-ink-subtle"}`}
              >
                {error ?? hint}
              </p>
            )}
          </div>
        );
      })}

      {state?.success && (
        <p role="status" className="text-sm text-positive">
          Password updated. Any other devices signed in to your account have been logged out.
        </p>
      )}

      {/* Changing it, or cancelling (back to the account page). */}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} aria-busy={pending} className={button("primary", "lg")}>
          {pending ? "Updating…" : "Change password"}
        </button>
        <Link href="/account" className={button("secondary", "lg")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
