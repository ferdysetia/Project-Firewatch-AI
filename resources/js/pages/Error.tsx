import { CorporateNavbar } from '../components/CorporateNavbar';
import { PageContainer } from '../components/PageContainer';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
            <CorporateNavbar />

            <div className="flex flex-1 items-center justify-center">
                <PageContainer as="main" variant="centered" className="flex items-center justify-center">
                    <div className="flex items-center gap-4 text-slate-600 dark:text-[#A1A09A]">
                        <span className="border-r border-slate-300 pr-4 text-lg font-semibold text-slate-900 dark:border-slate-700 dark:text-[#EDEDEC]">
                            {error.status}
                        </span>
                        <p className="text-sm">{error.message}</p>
                    </div>
                </PageContainer>
            </div>
        </div>
    );
}
