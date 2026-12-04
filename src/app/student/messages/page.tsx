import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireLearnerPage } from "@/server/http";
import { getBrand } from "@/server/brand";
import { MessagesApp } from "@/components/messages/messages-app";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ c?: string; m?: string }> }) {
  await requireLearnerPage();
  if (!(await getBrand()).flags.community) notFound();
  const sp = await searchParams;
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Community" title="Messages" description="Your college groups, course groups and private chats with the staff. Christ-honouring and moderated: no contact details, outside links or unkind words." />
      <MessagesApp initialConversation={uuid(sp.c)} initialMessage={uuid(sp.m)} />
    </div>
  );
}
