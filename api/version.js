export default function handler(req, res) {
  res.status(200).json({
    name: 'shpayz download',
    version: '2.0.0',
    status: 'ok',
    time: new Date().toISOString(),
  });
}
