import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Application from '@/models/Application';
import Job from '@/models/Job';
import InterviewReport, { IInterviewReport } from '@/models/InterviewReport';
import { Job as IJob } from '@/components/jobs/types';
import { Document } from 'mongoose';
import { dbUnavailableResponse } from '@/lib/api-response';

export const dynamic = 'force-dynamic';

interface IApplication {
    _id: string;
    jobId: IJob;
    candidateEmail: string;
    candidateName: string;
    status: string;
    interviewScore?: number;
    interviewDate?: Date;
    createdAt?: Date;
}

export async function GET(request: NextRequest) {
    try {
        await dbConnect();
    } catch (error) {
        console.error('Error connecting to database:', error);
        return dbUnavailableResponse();
    }

    try {
        const { searchParams } = new URL(request.url);
        const parsedPage = Number.parseInt(searchParams.get('page') || '1', 10);
        const parsedLimit = Number.parseInt(searchParams.get('limit') || '20', 10);
        const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
        const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : 20;
        const role = searchParams.get('role'); // 'candidate' or 'recruiter'
        const email = searchParams.get('email');

        let baseQuery: any = { status: { $in: ['Interviewing', 'Completed-Interview', 'Selected', 'Rejected'] } };
        // Demo filtering by role/email
        if (role === 'candidate' && email) {
            baseQuery.candidateEmail = email;
        }

        const skip = (page - 1) * limit;

        // Exclude heavy fields and fetch applications
        const applications = await Application.find(baseQuery)
            .select('-resumeData -atsAnalysis')
            .populate({ path: 'jobId', model: Job, select: 'title company _id location' })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        // Fetch all interview reports in parallel (fix waterfall)
        const applicationIds = applications.map((app: any) => app._id);
        const reportsMap = new Map();
        
        if (applicationIds.length > 0) {
            const reports = await InterviewReport.find({ 
                applicationId: { $in: applicationIds } 
            }).lean() as unknown as IInterviewReport[];
            
            reports.forEach((report: IInterviewReport) => {
                reportsMap.set(String(report.applicationId), report);
            });
        }

        // Map reports to applications (no waterfall)
        const populatedApplications = applications.map((app: any) => {
            const report = reportsMap.get(String(app._id));
            return {
                ...app,
                interviewScore: report && report.status === 'completed' ? report.feedback.overallScore : (app.interviewScore || 0),
                interviewDate: app.interviewStartDate || null,
                hasCompletedInterview: !!(report && report.status === 'completed'),
            };
        });

        const jobsWithInterviewCandidates = populatedApplications.reduce((acc, app: any) => {
            const job = app.jobId;
            if (!job) return acc;

            const jobId = job._id.toString();
            if (!acc[jobId]) {
                acc[jobId] = {
                    ...job,
                    candidates: [],
                };
            }
            acc[jobId].candidates.push(app);
            return acc;
        }, {} as Record<string, any>);

        for (const jobId in jobsWithInterviewCandidates) {
            jobsWithInterviewCandidates[jobId].candidates.sort((a: any, b: any) => b.interviewScore - a.interviewScore);
        }

        return NextResponse.json({ success: true, data: Object.values(jobsWithInterviewCandidates) });
    } catch (error) {
        console.error('Error fetching interviews:', error);
        return NextResponse.json(
            { success: false, error: 'Failed to fetch interviews' },
            { status: 500 },
        );
    }
}
