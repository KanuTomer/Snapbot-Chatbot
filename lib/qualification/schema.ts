import { z } from "zod";

const stringArray = z.array(z.string().trim().min(1)).default([]);

export const qualificationAnalysisSchema = z.object({
  intent: z.string().trim().min(1).max(100).nullable().default(null),
  sentiment: z.string().trim().min(1).max(100).nullable().default(null),
  interestLevel: z.string().trim().min(1).max(100).nullable().default(null),
  buyingStage: z.string().trim().min(1).max(100).nullable().default(null),
  customerProblems: stringArray,
  summary: z.string().trim().min(1).max(1000).nullable().default(null),
  keywords: stringArray,
  purchaseSignals: stringArray,
  enterpriseSignals: stringArray,
  budgetSignals: stringArray,
  demoInterest: z.boolean().default(false),
  pricingInterest: z.boolean().default(false),
  contactSharingDetection: z
    .object({
      hasEmail: z.boolean().default(false),
      email: z.string().email().nullable().default(null),
      hasPhone: z.boolean().default(false),
      phone: z.string().trim().min(5).max(50).nullable().default(null),
    })
    .default({
      hasEmail: false,
      email: null,
      hasPhone: false,
      phone: null,
    }),
  missingLeadInformation: stringArray,
  recommendedNextQuestion: z.string().trim().min(1).max(300).nullable().default(null),
  recommendedQualificationStrategy: z
    .string()
    .trim()
    .min(1)
    .max(400)
    .nullable()
    .default(null),
  profile: z
    .object({
      name: z.string().trim().min(1).max(120).nullable().default(null),
      email: z.string().email().nullable().default(null),
      phone: z.string().trim().min(5).max(50).nullable().default(null),
      company: z.string().trim().min(1).max(160).nullable().default(null),
      country: z.string().trim().min(1).max(120).nullable().default(null),
      teamSize: z.string().trim().min(1).max(120).nullable().default(null),
      budget: z.string().trim().min(1).max(160).nullable().default(null),
      timeline: z.string().trim().min(1).max(160).nullable().default(null),
      industry: z.string().trim().min(1).max(160).nullable().default(null),
      useCase: z.string().trim().min(1).max(240).nullable().default(null),
      currentSolution: z.string().trim().min(1).max(240).nullable().default(null),
      decisionMaker: z.string().trim().min(1).max(120).nullable().default(null),
      demoPreference: z.string().trim().min(1).max(160).nullable().default(null),
    })
    .default({
      name: null,
      email: null,
      phone: null,
      company: null,
      country: null,
      teamSize: null,
      budget: null,
      timeline: null,
      industry: null,
      useCase: null,
      currentSolution: null,
      decisionMaker: null,
      demoPreference: null,
    }),
});

export type QualificationAnalysis = z.infer<typeof qualificationAnalysisSchema>;

export const leadScoreResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  confidence: z.number().min(0).max(1),
  leadCategory: z.enum(["Cold", "Warm", "Hot", "Very Hot"]),
  reason: z.string().trim().min(1).max(500),
  positiveSignals: stringArray,
  negativeSignals: stringArray,
  missingQualificationData: stringArray,
  modelVersion: z.string().trim().min(1).max(120),
});

export type LeadScoreResult = z.infer<typeof leadScoreResultSchema>;
