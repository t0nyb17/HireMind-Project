import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import InterviewReport from '@/models/InterviewReport';
import { dbUnavailableResponse } from '@/lib/api-response';

export const dynamic = 'force-dynamic';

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
    const userId = searchParams.get('userId');

    const query: any = { applicationId: { $exists: false } };
    if (userId) query.userId = userId;

    const skip = (page - 1) * limit;
    const total = await InterviewReport.countDocuments(query);
    const reports = await InterviewReport.find(query).sort({ interviewDate: -1 }).skip(skip).limit(limit).lean();

    return NextResponse.json({ success: true, data: reports, pagination: { currentPage: page, totalPages: Math.ceil(total / limit), total, limit } });
  } catch (error) {
    console.error('Error fetching interview reports:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch interview reports' },
      { status: 500 },
    );
  }
}
