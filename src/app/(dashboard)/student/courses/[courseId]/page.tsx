import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText, Video, StickyNote, ExternalLink } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser, assertStudentEnrolled } from "@/lib/guards";
import { getVideoEmbedUrl } from "@/lib/validation/materials";
import { getAuthorizedMaterialFileUrl } from "@/lib/storage";
import { Card, Badge } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

export default async function StudentCourseDetailPage({
  params,
}: {
  params: Promise<{ courseId: string }>;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT") redirect("/login");

  const { courseId } = await params;
  const enrolled = await assertStudentEnrolled(user.id, courseId);
  if (!enrolled) {
    redirect("/student/courses");
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      topics: { orderBy: { orderIndex: "asc" } },
      materials: {
        orderBy: { createdAt: "desc" },
        include: { topic: { select: { name: true } } },
      },
    },
  });
  if (!course) notFound();

  return (
    <div className="space-y-6">
      <Link
        href="/student/courses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B6FA4] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Courses
      </Link>

      <div>
        <span className="rounded bg-[#0F2740] px-2 py-0.5 text-xs font-semibold text-white">
          {course.code}
        </span>
        <h1 className="mt-2 font-heading text-2xl font-bold text-[#0F2740]">
          {course.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{course.description}</p>
      </div>

      {course.materials.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-500">
          Your instructor hasn&apos;t uploaded any learning materials for this course yet.
        </Card>
      ) : (
        <div className="space-y-4">
          {course.materials.map((m) => {
            const embedUrl = m.type === "VIDEO_LINK" ? getVideoEmbedUrl(m.url) : null;
            return (
              <Card key={m.id} className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-[#0B6FA4]">
                      {m.type === "PDF" ? (
                        <FileText className="h-5 w-5" />
                      ) : m.type === "VIDEO_LINK" ? (
                        <Video className="h-5 w-5" />
                      ) : (
                        <StickyNote className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <h2 className="font-heading text-base font-semibold text-[#0F2740]">
                        {m.title}
                      </h2>
                      {m.description && (
                        <p className="text-sm text-slate-600">{m.description}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge tone="neutral">{m.type.replace("_", " ")}</Badge>
                        {m.topic && <Badge tone="blue">{m.topic.name}</Badge>}
                      </div>
                    </div>
                  </div>
                  {m.url && (
                    <a
                      href={m.type === "PDF" ? getAuthorizedMaterialFileUrl(m.id) : m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-[#0B6FA4] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#095B87]"
                    >
                      {m.type === "PDF" ? "Open PDF" : "Open Video"}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {m.type === "NOTES" && m.textContent && (
                  <div className="rounded-xl border border-slate-200 bg-[#F5F8FB] p-4 text-sm leading-relaxed whitespace-pre-wrap text-[#0F2740]">
                    {m.textContent}
                  </div>
                )}

                {embedUrl && (
                  <div className="aspect-video w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-black">
                    <iframe
                      src={embedUrl}
                      title={m.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="h-full w-full"
                    />
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
