import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export function StatusBarChart({
  title,
  data,
  dataKey = 'count',
  xKey = 'status',
  color = '#F97316',
}) {
  const hasData = (data || []).some((item) => Number(item[dataKey]) > 0);

  return (
    <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
      <h2 className="text-sm font-semibold text-[#171717]">{title}</h2>
      {!hasData ? (
        <div className="h-56 flex items-center justify-center text-xs text-[#737373] border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA]">
          No recorded data yet for this chart.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E5E5E5"
                vertical={false}
              />
              <XAxis
                dataKey={xKey}
                tick={{ fontSize: 11, fill: '#737373' }}
                axisLine={{ stroke: '#E5E5E5' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#737373' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E5E5E5',
                  fontSize: '12px',
                  borderRadius: '4px',
                }}
              />
              <Bar dataKey={dataKey} fill={color} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function OutcomeChart({ title, data, xKey, emptyMessage }) {
  return (
    <div className="bg-white border border-[#E5E5E5] rounded p-5 space-y-4">
      <h2 className="text-sm font-semibold text-[#171717]">{title}</h2>
      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center text-xs text-[#737373] border border-dashed border-[#E5E5E5] rounded bg-[#FAFAFA] px-4 text-center">
          {emptyMessage}
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#E5E5E5"
                vertical={false}
              />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#737373' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#737373' }} />
              <Tooltip />
              <Bar dataKey="accepted" fill="#16A34A" name="Accepted" />
              <Bar dataKey="joined" fill="#F97316" name="Joined" />
              <Bar dataKey="declined" fill="#DC2626" name="Declined" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function PlacementOutcomeCharts({ companyStats, branchStats }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <OutcomeChart
        title="Company-Wise Outcomes (5+ Offers)"
        data={companyStats}
        xKey="companyName"
        emptyMessage="No company has reached the 5-offer privacy threshold yet."
      />
      <OutcomeChart
        title="Branch-Wise Outcomes (5+ Offers)"
        data={branchStats}
        xKey="branch"
        emptyMessage="No branch has reached the 5-offer privacy threshold yet."
      />
    </div>
  );
}
