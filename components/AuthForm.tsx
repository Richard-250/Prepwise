"use client";

import { z } from "zod";
import Link from "next/link";
import Image from "next/image";
import { toast } from "react-hot-toast";
import { auth } from "@/firebase/client";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useEffect } from "react";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";

import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";

import { signIn, signUp } from "@/lib/actions/auth.action";
import FormField from "./FormField";

type FormType = "sign-in" | "sign-up";

// Validation rules
const passwordRules = [
  { regex: /.{8,}/, text: "At least 8 characters" },
  { regex: /[A-Z]/, text: "One uppercase letter" },
  { regex: /[a-z]/, text: "One lowercase letter" },
  { regex: /[0-9]/, text: "One number" },
  { regex: /[^A-Za-z0-9]/, text: "One special character (!@#$%^&*)" },
];

const nameRules = [
  { regex: /.{3,}/, text: "At least 3 characters" },
  { regex: /^[a-zA-Z\s]+$/, text: "Only letters and spaces" },
];

const authFormSchema = (type: FormType) => {
  return z.object({
    name:
      type === "sign-up"
        ? z
            .string()
            .min(3, "Name must be at least 3 characters")
            .max(50, "Name must not exceed 50 characters")
            .regex(/^[a-zA-Z\s]+$/, "Name can only contain letters and spaces")
        : z.string().optional(),
    email: z
      .string()
      .min(1, "Email is required")
      .email("Please enter a valid email address"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter")
      .regex(/[0-9]/, "Password must contain at least one number")
      .regex(
        /[^A-Za-z0-9]/,
        "Password must contain at least one special character"
      ),
  });
};

// Validation indicator component
const ValidationIndicator = ({ met }: { met: boolean }) => (
  <span
    className={`inline-block w-4 h-4 rounded-full mr-2 flex-shrink-0 ${
      met ? "bg-green-500" : "bg-gray-300"
    }`}
  >
    {met && (
      <svg
        className="w-4 h-4 text-white"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path d="M5 13l4 4L19 7"></path>
      </svg>
    )}
  </span>
);

const AuthForm = ({ type }: { type: FormType }) => {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [isFormValid, setIsFormValid] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [nameValue, setNameValue] = useState("");
  const [emailValue, setEmailValue] = useState("");

  const formSchema = authFormSchema(type);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      name: "",
      email: "",
      password: "",
    },
  });

  const watchedFields = form.watch();

  // Update field values for real-time validation display
  useEffect(() => {
    setPasswordValue(watchedFields.password || "");
    setNameValue(watchedFields.name || "");
    setEmailValue(watchedFields.email || "");
  }, [watchedFields]);

  // Check form validity
  useEffect(() => {
    const checkFormValidity = async () => {
      const values = form.getValues();

      try {
        await formSchema.parseAsync(values);
        const hasErrors = Object.keys(form.formState.errors).length > 0;
        setIsFormValid(!hasErrors && form.formState.isDirty);
      } catch {
        setIsFormValid(false);
      }
    };

    checkFormValidity();
  }, [watchedFields, form, formSchema]);

  // Check password rules
  const passwordValidation = passwordRules.map((rule) => ({
    ...rule,
    met: rule.regex.test(passwordValue),
  }));

  // Check name rules
  const nameValidation = nameRules.map((rule) => ({
    ...rule,
    met: rule.regex.test(nameValue),
  }));

  // Check email validity
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue);

  const onSubmit = async (data: z.infer<typeof formSchema>) => {
    setIsLoading(true);

    try {
      if (type === "sign-up") {
        const { name, email, password } = data;

        const userCredential = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );

        const result = await signUp({
          uid: userCredential.user.uid,
          name: name!,
          email,
          password,
        });

        if (!result.success) {
          toast.error(result.message);
          return;
        }

        toast.success("Account created successfully. Please sign in.");
        router.push("/sign-in");
      } else {
        const { email, password } = data;

        // Show loading toast
        const loadingToast = toast.loading("Signing in...");

        try {
          const userCredential = await signInWithEmailAndPassword(
            auth,
            email,
            password
          );

          toast.dismiss(loadingToast);
          toast.success("Authentication successful!");

          const idToken = await userCredential.user.getIdToken();
          if (!idToken) {
            toast.error("Failed to get authentication token. Please try again.");
            return;
          }

          // Show verifying toast
          const verifyingToast = toast.loading("Verifying credentials...");

          const result = await signIn({
            email,
            idToken,
          });

          toast.dismiss(verifyingToast);

          if (!result.success) {
            toast.error(result.message || "Sign in failed. Please try again.");
            return;
          }

          toast.success("Welcome back! Redirecting...");
          
          setTimeout(() => {
            router.push("/");
          }, 500);
        } catch (signInError: unknown) {
          toast.dismiss(loadingToast);
          
          // Re-throw to be caught by outer catch block
          throw signInError;
        }
      }
    } catch (error: unknown) {
  //     console.log("🔥 Firebase Raw Error:", JSON.stringify(error, null, 2));
  // console.error("Auth error:", error);

  let errorTitle = "Authentication Error";
  let errorMessage = "An unexpected error occurred.";

  if (typeof error === "string") {
    errorMessage = error;
  } else if (error instanceof Error) {
    errorMessage = error.message;
  } else if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: string }).code === "string"
  ) {
    const firebaseError = error as { code: string; message?: string };

    switch (firebaseError.code) {
      case "auth/email-already-in-use":
        errorTitle = "Email Already Registered";
        errorMessage = "This email is already registered. Please sign in or use a different email.";
        break;
      case "auth/weak-password":
        errorTitle = "Weak Password";
        errorMessage = "Your password is too weak. Please use a stronger one.";
        break;
      case "auth/invalid-email":
        errorTitle = "Invalid Email";
        errorMessage = "Please enter a valid email address.";
        break;
      case "auth/user-not-found":
        errorTitle = "Account Not Found";
        errorMessage = "No account found with this email.";
        break;
      case "auth/wrong-password":
        errorTitle = "Incorrect Password";
        errorMessage = "Wrong password. Please try again.";
        break;
      default:
        errorTitle = "Authentication Failed";
        errorMessage = firebaseError.message || "An unknown Firebase error occurred.";
    }
  }


  // ✅ Ensure toast always gets a string
  toast.error(`${errorTitle}: ${errorMessage}`);
} finally {
      setIsLoading(false);
    }
  };

  const isSignIn = type === "sign-in";

  return (
    <div className="card-border lg:min-w-[566px]">
      <div className="flex flex-col gap-6 card py-14 px-10">
        <div className="flex flex-row gap-2 justify-center">
          <Image src="/logo.svg" alt="logo" height={32} width={38} />
          <h2 className="text-primary-100">PrepWise</h2>
        </div>

        <h3>Practice job interviews with AI</h3>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="w-full space-y-6 mt-4 form"
          >
            {!isSignIn && (
              <div>
                <FormField
                  control={form.control}
                  name="name"
                  label="Name"
                  placeholder="Your Name"
                  type="text"
                />
                {nameValue && (
                  <div className="mt-2 p-3 bg-gray-50 rounded-md border border-gray-200">
                    <p className="text-xs font-semibold text-gray-700 mb-2">
                      Name Requirements:
                    </p>
                    {nameValidation.map((rule, index) => (
                      <div key={index} className="flex items-center mb-1">
                        <ValidationIndicator met={rule.met} />
                        <span
                          className={`text-xs ${
                            rule.met ? "text-green-600" : "text-gray-600"
                          }`}
                        >
                          {rule.text}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <FormField
                control={form.control}
                name="email"
                label="Email"
                placeholder="Your email address"
                type="email"
              />
              {emailValue && (
                <div className="mt-2 p-3 bg-gray-50 rounded-md border border-gray-200">
                  <div className="flex items-center">
                    <ValidationIndicator met={isEmailValid} />
                    <span
                      className={`text-xs ${
                        isEmailValid ? "text-green-600" : "text-gray-600"
                      }`}
                    >
                      Valid email format (e.g., user@example.com)
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <FormField
                control={form.control}
                name="password"
                label="Password"
                placeholder="Enter your password"
                type="password"
              />
              {passwordValue && (
                <div className="mt-2 p-3 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-xs font-semibold text-gray-700 mb-2">
                    Password Requirements:
                  </p>
                  {passwordValidation.map((rule, index) => (
                    <div key={index} className="flex items-center mb-1">
                      <ValidationIndicator met={rule.met} />
                      <span
                        className={`text-xs ${
                          rule.met ? "text-green-600" : "text-gray-600"
                        }`}
                      >
                        {rule.text}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Button
              className="btn"
              type="submit"
              disabled={isLoading || !isFormValid}
            >
              {isLoading
                ? isSignIn
                  ? "Signing In..."
                  : "Creating Account..."
                : isSignIn
                ? "Sign In"
                : "Create an Account"}
            </Button>
          </form>
        </Form>

        <p className="text-center">
          {isSignIn ? "No account yet?" : "Have an account already?"}
          <Link
            href={!isSignIn ? "/sign-in" : "/sign-up"}
            className="font-bold text-user-primary ml-1"
          >
            {!isSignIn ? "Sign In" : "Sign Up"}
          </Link>
        </p>
      </div>
    </div>
  );
};

export default AuthForm;