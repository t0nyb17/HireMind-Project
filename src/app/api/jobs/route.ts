// src/app/api/jobs/route.ts
import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Job from '@/models/Job';
import { dbUnavailableResponse } from '@/lib/api-response';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('Error connecting to database:', error);
    return dbUnavailableResponse();
  }

  const { searchParams } = new URL(request.url);
  const parsedPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const parsedLimit = Number.parseInt(searchParams.get('limit') || '10', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : 10;
  const filter = searchParams.get('filter');

  try {
    let query: any = {};
    if (filter === 'active') {
      query.expiryDate = { $gte: new Date() };
    }

    const skip = (page - 1) * limit;
    const totalJobs = await Job.countDocuments(query);
    const jobs = await Job.find(query)
      .select('title company location skills expiryDate applications status description salaryRange')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return NextResponse.json({
      success: true,
      data: jobs,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalJobs / limit),
        totalJobs,
        limit,
      }
    });
  } catch (error) {
    console.error('Error fetching jobs:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch jobs' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('Error connecting to database:', error);
    return dbUnavailableResponse();
  }

  try {
    const body = await request.json();
    const job = await Job.create(body);
    return NextResponse.json({ success: true, data: job }, { status: 201 });
  } catch (error) {
    const err = error as Error;
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
