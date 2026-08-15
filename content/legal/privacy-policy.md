# **Privacy Policy**

**Last updated:** June 9, 2026

SnapBot ("we", "us", "our") operates a multi-tenant SaaS platform that lets businesses create AI chatbots trained on their own content.

This Privacy Policy explains how we collect, use, store, and protect information when you use SnapBot.

---

## **1. Introduction**

SnapBot provides organization-scoped AI chatbots with website knowledge import, RAG-powered chat, FAQ generation, embeddable widgets, team collaboration, and optional REST API access (Agency plan).

By using our service, you agree to the practices described in this policy.

---

## **2. Information We Collect**

### **Account and Profile Information**

When you register or sign in (email/password or OAuth via Google/GitHub), we collect:

* Email address and authentication credentials (managed by Supabase Auth)
* Full name and profile metadata from OAuth providers
* Account status, including suspension flags if applicable

### **Organization and Team Data**

* Organization names, slugs, and widget authentication keys
* Team membership roles (owner, admin, member)
* Team invite emails and invite status

### **Knowledge Base Content**

When you import a website or add content, we store:

* Source URLs and import job metadata
* Crawled page titles, URLs, and markdown content
* Text chunks and vector embeddings used for RAG search
* FAQ sets and individual FAQ question/answer pairs

### **Chat and Widget Data**

* Questions submitted through the dashboard chat tester, embedded widget, or API
* Generated answers, citation metadata, and detected language
* Browser locale hints when provided

Widget visitors on your embedded site interact with your organization's chatbot. Their messages are processed to generate responses but are not used to create standalone visitor accounts.

### **Billing and Usage Data**

* Subscription plan, status, trial dates, and credit balance
* Usage counters (messages, crawls, resyncs, pages indexed, FAQ generations, credits used)
* Payment records, invoices, and Razorpay transaction metadata
* Razorpay customer ID associated with your profile

### **API Keys and Tokens**

#### **BYOK Plans**

* Your Gemini API key, encrypted at rest
* We never store plaintext keys

#### **Agency Plan**

* API token hashes (SHA-256)
* Plaintext tokens are shown once at creation

Additional metadata stored:

* Token usage metadata (last used timestamp, scopes)

---

## **3. How We Use Information**

We use collected information to:

* Provide, operate, and improve the SnapBot platform
* Authenticate users and enforce organization-level access control
* Crawl websites, index content, and power RAG chat responses
* Generate FAQs, customize widgets, and deliver embed configurations
* Enforce subscription limits, credits, and usage quotas
* Process payments through Razorpay
* Send team invite emails and operational alerts
* Detect and prevent abuse, including rate limiting on API endpoints
* Comply with legal obligations

---

## **4. Third-Party Services**

We use trusted third-party service providers to operate and deliver the SnapBot platform. These providers may process data on our behalf in accordance with their own privacy and security practices.

### **Supabase**

* Authentication and user management
* Database hosting and storage
* Row-level security and access control

### **Google Gemini**

* AI-powered chat response generation
* Text embedding generation for retrieval and search

### **Firecrawl**

* Website crawling
* Content extraction and processing for knowledge base imports

### **Razorpay**

* Payment processing
* Subscription billing and transaction management

### **Resend**

* Transactional email delivery
* Team invitations, notifications, and operational alerts

Each provider processes data according to its own privacy policy and terms of service.

Users on Bring Your Own Key (BYOK) plans may send data directly to Google Gemini using their own API credentials.

---

## **5. Data Storage and Security**

* Data is stored in Supabase (PostgreSQL) with row-level security scoped to organization membership
* Platform provider keys and BYOK user keys are encrypted at rest using AES encryption
* API tokens are stored as one-way hashes; plaintext is never persisted after creation
* Razorpay webhooks are verified with HMAC-SHA256 signatures
* HTTP security headers are applied to application routes (excluding the public widget script)

No system is 100% secure. We implement reasonable safeguards but cannot guarantee absolute security.

---

## **6. Cookies and Authentication**

SnapBot uses HTTP cookies to maintain your authenticated session (Supabase JWT).

These cookies are essential for the service to function.

We do not use third-party advertising cookies.

---

## **7. Bring Your Own Key (BYOK)**

If you are on a BYOK plan, you supply your own Google Gemini API key.

Your key is encrypted before storage and is used only to process your organization's AI requests.

You are responsible for compliance with Google's terms and for key security on your side.

---

## **8. Widget and End-Users**

If you embed the SnapBot widget on your website, your site visitors may submit chat messages.

Those messages are processed on behalf of your organization to generate answers from your knowledge base.

You are the data controller for your visitors' interactions; SnapBot acts as a processor for that chat data.

---

## **9. Data Retention**

We retain your data for as long as your account is active or as needed to provide the service.

If you delete your organization or close your account, associated data may be deleted or anonymized in accordance with our operational procedures.

Billing records may be retained as required by law.

---

## **10. Your Rights**

Depending on your jurisdiction, you may have the right to:

* Access the personal data we hold about you
* Correct inaccurate information
* Request deletion of your account and associated data
* Object to or restrict certain processing

To exercise these rights, contact us at the support email listed below.

---

## **11. Children's Privacy**

SnapBot is not intended for users under 13 years of age.

We do not knowingly collect personal information from children.

---

## **12. Changes to This Policy**

We may update this Privacy Policy from time to time.

We will post the revised policy on this page with an updated **"Last updated"** date.

Continued use of the service after changes constitutes acceptance.

---

## **13. Contact Us**

For privacy-related questions or requests, contact us at the support email displayed on our website or in your account settings.
