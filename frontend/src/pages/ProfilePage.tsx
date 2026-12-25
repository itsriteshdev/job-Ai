import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Award,
  Briefcase,
  CheckCircle2,
  Circle,
  FolderGit2,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  Loader2,
  Save,
  User,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { profileApi } from '@/lib/api';
import { getApiErrorMessage } from '@/lib/apiClient';
import { useAuth } from '@/features/auth/AuthContext';
import { getInitials } from '@/lib/utils';
import { EducationSection } from '@/features/profile/EducationSection';
import { SkillsSection } from '@/features/profile/SkillsSection';
import { ExperienceSection } from '@/features/profile/ExperienceSection';
import { ProjectsSection } from '@/features/profile/ProjectsSection';
import { CertificationsSection } from '@/features/profile/CertificationsSection';
import { PageHeader } from '@/components/shared/PageHeader';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const optionalUrl = z
  .string()
  .trim()
  .max(255)
  .optional()
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const u = new URL(v);
        return u.protocol === 'https:' || u.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Enter a valid http(s) URL' }
  );

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  headline: z.string().trim().max(160).optional(),
  phone: z
    .string()
    .trim()
    .max(40)
    .optional()
    .refine((v) => !v || /^[+()0-9\s.-]{6,40}$/.test(v), {
      message: 'Enter a valid phone number',
    }),
  location: z.string().trim().max(120).optional(),
  linkedinUrl: optionalUrl,
  githubUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  professionalSummary: z.string().trim().max(2000).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const TAB_KEYS = new Set(['overview', 'education', 'skills', 'experience', 'projects', 'certifications']);

export function ProfilePage() {
  const queryClient = useQueryClient();
  const { updateLocalUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab') ?? 'overview';
  const activeTab = TAB_KEYS.has(rawTab) ? rawTab : 'overview';

  const setActiveTab = (tab: string) => {
    setSearchParams(tab === 'overview' ? {} : { tab });
  };

  const { data: profile, isLoading, isError, error } = useQuery({
    queryKey: ['profile'],
    queryFn: profileApi.get,
  });

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: '',
      headline: '',
      phone: '',
      location: '',
      linkedinUrl: '',
      githubUrl: '',
      portfolioUrl: '',
      professionalSummary: '',
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        name: profile.name,
        headline: profile.headline,
        phone: profile.phone,
        location: profile.location,
        linkedinUrl: profile.linkedinUrl,
        githubUrl: profile.githubUrl,
        portfolioUrl: profile.portfolioUrl,
        professionalSummary: profile.professionalSummary || profile.bio,
      });
    }
  }, [profile, form]);

  const saveMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      profileApi.update({
        ...values,
        bio: values.professionalSummary,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile'], updated);
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'overview'] });
      updateLocalUser({ name: updated.name });
      form.reset({
        name: updated.name,
        headline: updated.headline,
        phone: updated.phone,
        location: updated.location,
        linkedinUrl: updated.linkedinUrl,
        githubUrl: updated.githubUrl,
        portfolioUrl: updated.portfolioUrl,
        professionalSummary: updated.professionalSummary || updated.bio,
      });
      toast.success('Candidate profile saved');
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-10 w-full max-w-xl" />
        <Skeleton className="h-[460px] rounded-xl" />
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <Card className="border-red-200 bg-red-50/40">
        <CardContent className="flex items-center gap-3 py-8 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{getApiErrorMessage(error, 'Failed to load candidate profile.')}</span>
        </CardContent>
      </Card>
    );
  }

  const completion = profile.completion;
  const summaryVal = form.watch('professionalSummary') ?? '';

  const sectionTabMap: Record<string, string> = {
    personalInfo: 'overview',
    professionalSummary: 'overview',
    education: 'education',
    skills: 'skills',
    experience: 'experience',
    projects: 'projects',
    certifications: 'certifications',
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <PageHeader
        title="Candidate Profile"
        description="Manage your verified personal information, education, skills, experience, projects, and certifications."
        badge={
          <Badge variant={completion.percentage === 100 ? 'success' : 'default'}>
            {completion.percentage}% complete
          </Badge>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="overview">
            <User className="h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="education">
            <GraduationCap className="h-4 w-4" />
            Education
          </TabsTrigger>
          <TabsTrigger value="skills">
            <Wrench className="h-4 w-4" />
            Skills
          </TabsTrigger>
          <TabsTrigger value="experience">
            <Briefcase className="h-4 w-4" />
            Experience
          </TabsTrigger>
          <TabsTrigger value="projects">
            <FolderGit2 className="h-4 w-4" />
            Projects
          </TabsTrigger>
          <TabsTrigger value="certifications">
            <Award className="h-4 w-4" />
            Certifications
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-4">
                  <Avatar className="h-14 w-14">
                    <AvatarFallback className="text-base">
                      {getInitials(form.watch('name') || profile.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <CardTitle className="text-lg">{form.watch('name') || profile.name}</CardTitle>
                    <CardDescription>{profile.email}</CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                <form
                  onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))}
                  className="space-y-5"
                  noValidate
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-name">Full name</Label>
                      <Input id="prof-name" {...form.register('name')} />
                      {form.formState.errors.name && (
                        <p className="text-xs text-red-600">{form.formState.errors.name.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-email">Email (account)</Label>
                      <Input id="prof-email" value={profile.email} disabled readOnly />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prof-headline">Professional headline</Label>
                    <Input
                      id="prof-headline"
                      placeholder="e.g., Full-Stack Software Engineer · TypeScript, React, PostgreSQL"
                      {...form.register('headline')}
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-phone">Phone number</Label>
                      <Input id="prof-phone" placeholder="+1 (555) 234-5678" {...form.register('phone')} />
                      {form.formState.errors.phone && (
                        <p className="text-xs text-red-600">{form.formState.errors.phone.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-location">Location</Label>
                      <Input id="prof-location" placeholder="San Francisco, CA (Remote)" {...form.register('location')} />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-linkedin" className="inline-flex items-center gap-1.5">
                        <Linkedin className="h-3.5 w-3.5 text-navy-400" />
                        LinkedIn URL
                      </Label>
                      <Input id="prof-linkedin" type="url" placeholder="https://linkedin.com/in/..." {...form.register('linkedinUrl')} />
                      {form.formState.errors.linkedinUrl && (
                        <p className="text-xs text-red-600">{form.formState.errors.linkedinUrl.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-github" className="inline-flex items-center gap-1.5">
                        <Github className="h-3.5 w-3.5 text-navy-400" />
                        GitHub URL
                      </Label>
                      <Input id="prof-github" type="url" placeholder="https://github.com/..." {...form.register('githubUrl')} />
                      {form.formState.errors.githubUrl && (
                        <p className="text-xs text-red-600">{form.formState.errors.githubUrl.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-portfolio" className="inline-flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5 text-navy-400" />
                        Portfolio URL
                      </Label>
                      <Input id="prof-portfolio" type="url" placeholder="https://yoursite.dev" {...form.register('portfolioUrl')} />
                      {form.formState.errors.portfolioUrl && (
                        <p className="text-xs text-red-600">{form.formState.errors.portfolioUrl.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="prof-summary">Professional summary</Label>
                    <Textarea
                      id="prof-summary"
                      rows={4}
                      placeholder="Summarize your core experience, technical focus, and career goals (30+ characters recommended)..."
                      {...form.register('professionalSummary')}
                    />
                    <div className="flex justify-between text-[11px] text-navy-400">
                      <span>Used as verified context in future AI matching &amp; resume tailoring.</span>
                      <span>{summaryVal.length}/2000</span>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 border-t border-navy-100 pt-5">
                    <Button type="submit" disabled={saveMutation.isPending}>
                      {saveMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Save profile
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Weighted Completion Breakdown Card */}
            <Card className="h-fit">
              <CardHeader>
                <CardTitle>Profile Completion</CardTitle>
                <CardDescription>
                  Weighted strictly on verified, user-confirmed information.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-navy-700">
                      {completion.completedSections ?? completion.completedCount} of{' '}
                      {completion.totalSections ?? completion.totalCount} sections complete
                    </span>
                    <span className="text-indigo-600">{completion.percentage}%</span>
                  </div>
                  <Progress value={completion.percentage} />
                </div>

                <ul className="space-y-2">
                  {(completion.sections ?? []).map((sec) => (
                    <li key={sec.key}>
                      <button
                        type="button"
                        onClick={() => setActiveTab(sectionTabMap[sec.key] ?? 'overview')}
                        className="flex w-full items-start justify-between gap-2 rounded-lg border border-navy-100 bg-navy-50/50 p-2.5 text-left transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
                      >
                        <div className="flex items-start gap-2">
                          {sec.completed ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="mt-0.5 h-4 w-4 shrink-0 text-navy-300" />
                          )}
                          <div>
                            <p className="text-xs font-semibold text-navy-900">{sec.label}</p>
                            <p className="text-[11px] text-navy-500">{sec.detail}</p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[11px] font-medium text-navy-500">
                          {sec.earned}/{sec.weight}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="education">
          <EducationSection />
        </TabsContent>

        <TabsContent value="skills">
          <SkillsSection />
        </TabsContent>

        <TabsContent value="experience">
          <ExperienceSection />
        </TabsContent>

        <TabsContent value="projects">
          <ProjectsSection />
        </TabsContent>

        <TabsContent value="certifications">
          <CertificationsSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
