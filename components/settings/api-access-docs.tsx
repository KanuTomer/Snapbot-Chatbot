"use client";

import { useState } from "react";
import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ApiAccessDocsProps = {
  baseUrl: string;
};

function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-1">
      {label && <p className="text-xs font-medium">{label}</p>}
      <div className="relative">
        <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs pr-12">
          {code}
        </pre>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="absolute right-1 top-1 h-7 px-2"
          onClick={handleCopy}
        >
          <Copy className="size-3.5" />
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

export function ApiAccessDocs({ baseUrl }: ApiAccessDocsProps) {
  const chatCurl = `curl -X POST ${baseUrl}/api/v1/organizations/ORG_ID/chat \\
  -H "Authorization: Bearer sbt_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"What are your hours?"}'`;

  const chatJs = `const response = await fetch(
  "${baseUrl}/api/v1/organizations/ORG_ID/chat",
  {
    method: "POST",
    headers: {
      Authorization: "Bearer sbt_YOUR_TOKEN",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ question: "What are your hours?" }),
  }
);
const data = await response.json();
console.log(data.answer, data.citations);`;

  const chatPython = `import requests

response = requests.post(
    "${baseUrl}/api/v1/organizations/ORG_ID/chat",
    headers={
        "Authorization": "Bearer sbt_YOUR_TOKEN",
        "Content-Type": "application/json",
    },
    json={"question": "What are your hours?"},
)
data = response.json()
print(data["answer"])`;

  const knowledgeCurl = `curl "${baseUrl}/api/v1/organizations/ORG_ID/knowledge?query=hours&limit=50" \\
  -H "Authorization: Bearer sbt_YOUR_TOKEN"`;

  const importCurl = `curl "${baseUrl}/api/v1/organizations/ORG_ID/imports/JOB_ID" \\
  -H "Authorization: Bearer sbt_YOUR_TOKEN"`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Overview</CardTitle>
          <CardDescription>
            Programmatic access to chat, knowledge, and import status for
            organizations you belong to. Requires an Agency plan (
            <code>allow_api_access</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            <strong className="text-foreground">Base URL:</strong>{" "}
            <code>{baseUrl}</code>
          </p>
          <p>
            Replace <code>ORG_ID</code> with your organization UUID and{" "}
            <code>JOB_ID</code> with an import job UUID from the dashboard.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Authentication</CardTitle>
          <CardDescription>
            Send your API token in the Authorization header.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <CodeBlock code={`Authorization: Bearer sbt_abc123...`} />
          <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
            <li>Tokens start with <code>sbt_</code> and are shown only once at creation.</li>
            <li>Store tokens securely; they cannot be retrieved later.</li>
            <li>Revoke unused tokens from this page.</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Scopes</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Scope</TableHead>
                <TableHead>Allows</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>
                  <code>read</code>
                </TableCell>
                <TableCell className="text-sm">
                  GET knowledge, GET import job status
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>
                  <code>chat</code>
                </TableCell>
                <TableCell className="text-sm">
                  POST chat (RAG answers with citations)
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <p className="mt-3 text-xs text-muted-foreground">
            New tokens include both scopes. Requests without the required scope
            return 403.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Rate limits</CardTitle>
          <CardDescription>
            Burst limits per token (in addition to monthly plan quotas).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Endpoint type</TableHead>
                <TableHead>Limit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Chat (POST)</TableCell>
                <TableCell>20 requests / minute / token</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Read (GET)</TableCell>
                <TableCell>60 requests / minute / token</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Org chat aggregate</TableCell>
                <TableCell>40 requests / minute / organization</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Failed auth</TableCell>
                <TableCell>30 attempts / minute / IP</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <CodeBlock
            label="429 response"
            code={`{
  "error": "rate_limit_exceeded",
  "message": "Too many requests. Please retry later.",
  "retryAfterSeconds": 42
}`}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Billing</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            <strong className="text-foreground">Chat</strong> bills against the
            organization owner&apos;s plan: 1 message toward{" "}
            <code>max_messages</code> and 0.1 credits per successful reply.
          </p>
          <p>
            <strong className="text-foreground">Knowledge</strong> and{" "}
            <strong className="text-foreground">import status</strong> are free
            (read-only, rate-limited).
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Endpoints</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Method</TableHead>
                <TableHead>Path</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead>Billing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>POST</TableCell>
                <TableCell className="font-mono text-xs">
                  /api/v1/organizations/{"{orgId}"}/chat
                </TableCell>
                <TableCell>chat</TableCell>
                <TableCell>Yes</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>GET</TableCell>
                <TableCell className="font-mono text-xs">
                  /api/v1/organizations/{"{orgId}"}/knowledge
                </TableCell>
                <TableCell>read</TableCell>
                <TableCell>No</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>GET</TableCell>
                <TableCell className="font-mono text-xs">
                  /api/v1/organizations/{"{orgId}"}/imports/{"{jobId}"}
                </TableCell>
                <TableCell>read</TableCell>
                <TableCell>No</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">POST Chat</CardTitle>
          <CardDescription>
            Ask a question; answers are grounded in imported website content.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm">
            <p className="font-medium mb-1">Request body</p>
            <CodeBlock
              code={`{
  "question": "What is your refund policy?",
  "importJobId": "optional-uuid",
  "limit": 8,
  "threshold": 0.5,
  "browserLocale": "en"
}`}
            />
          </div>
          <div className="text-sm">
            <p className="font-medium mb-1">Success response (200)</p>
            <CodeBlock
              code={`{
  "answer": "You can request a refund within 30 days...",
  "canAnswer": true,
  "language": "en",
  "citations": [
    { "title": "Refund Policy", "url": "https://example.com/refund" }
  ]
}`}
            />
          </div>
          <CodeBlock code={chatCurl} label="curl" />
          <CodeBlock code={chatJs} label="JavaScript" />
          <CodeBlock code={chatPython} label="Python" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">GET Knowledge</CardTitle>
          <CardDescription>
            List or search imported pages. Optional query params:{" "}
            <code>query</code>, <code>limit</code> (max 100, default 50).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <CodeBlock
            code={`{
  "pages": [
    {
      "id": "...",
      "title": "About Us",
      "url": "https://example.com/about",
      "markdown_content": "..."
    }
  ],
  "total": 42,
  "limit": 50
}`}
            label="Success response (200)"
          />
          <CodeBlock code={knowledgeCurl} label="curl" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">GET Import job status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <CodeBlock
            code={`{
  "job": {
    "id": "...",
    "sourceUrl": "https://example.com",
    "status": "completed",
    "pageCount": 25,
    "errorMessage": null,
    "createdAt": "...",
    "completedAt": "..."
  },
  "pages": [
    { "id": "...", "title": "Home", "url": "https://example.com", "createdAt": "..." }
  ]
}`}
            label="Success response (200)"
          />
          <CodeBlock code={importCurl} label="curl" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Error codes</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead>Meaning</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>400</TableCell>
                <TableCell>Invalid JSON or validation error</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>401</TableCell>
                <TableCell>Missing or invalid token</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>403</TableCell>
                <TableCell>Insufficient scope, suspended account</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>402</TableCell>
                <TableCell>
                  Plan limit exceeded (messages, credits, trial expired)
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>404</TableCell>
                <TableCell>Import job not found</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>429</TableCell>
                <TableCell>Rate limit exceeded</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>500</TableCell>
                <TableCell>Server error</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <CodeBlock
            label="402 limit example"
            code={`{
  "error": "limit_exceeded",
  "code": "MESSAGES",
  "message": "Monthly message limit reached (1000).",
  "upgradeUrl": "/billing"
}`}
          />
        </CardContent>
      </Card>
    </div>
  );
}
