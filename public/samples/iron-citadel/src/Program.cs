using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace IronCitadel;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        if (args.Contains("--smoke-test", StringComparer.OrdinalIgnoreCase))
        {
            return 0;
        }

        ApplicationConfiguration.Initialize();
        Application.Run(new CitadelForm());
        return 0;
    }
}

internal sealed class CitadelForm : Form
{
    private readonly System.Windows.Forms.Timer _timer;
    private readonly PointF[] _path =
    [
        new(40, 120),
        new(250, 120),
        new(250, 360),
        new(540, 360),
        new(540, 180),
        new(800, 180)
    ];

    private readonly PointF[] _pads =
    [
        new(150, 210),
        new(350, 240),
        new(450, 285),
        new(450, 115),
        new(650, 260),
        new(660, 105)
    ];

    private readonly List<Turret> _turrets = [];
    private readonly List<EnemyUnit> _enemies = [];
    private readonly List<LaserBeam> _beams = [];

    private int _gold = 120;
    private int _citadelHp = 100;
    private int _wave = 1;
    private int _score;
    private float _spawnCooldown = 0.7f;
    private float _waveClock;
    private bool _gameOver;

    public CitadelForm()
    {
        Text = "Iron Citadel Tactics [DÉMO DESKTOP WINDOWS x64]";
        ClientSize = new Size(860, 520);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        DoubleBuffered = true;
        BackColor = Color.FromArgb(11, 17, 32);

        MouseDown += OnCanvasClick;
        KeyPreview = true;
        KeyDown += (_, e) =>
        {
            if (e.KeyCode == Keys.R) ResetGame();
            if (e.KeyCode == Keys.Escape) Close();
        };

        _timer = new System.Windows.Forms.Timer { Interval = 16 };
        _timer.Tick += (_, _) =>
        {
            UpdateSimulation(0.016f);
            Invalidate();
        };
        _timer.Start();
    }

    private void ResetGame()
    {
        _gold = 120;
        _citadelHp = 100;
        _wave = 1;
        _score = 0;
        _spawnCooldown = 0.7f;
        _waveClock = 0;
        _gameOver = false;
        _turrets.Clear();
        _enemies.Clear();
        _beams.Clear();
    }

    private void OnCanvasClick(object? sender, MouseEventArgs e)
    {
        if (_gameOver)
        {
            ResetGame();
            return;
        }

        foreach (var pad in _pads)
        {
            var dist = MathF.Sqrt((e.X - pad.X) * (e.X - pad.X) + (e.Y - pad.Y) * (e.Y - pad.Y));
            if (dist <= 26f)
            {
                if (_gold >= 50 && !_turrets.Any(t => t.Position == pad))
                {
                    _gold -= 50;
                    _turrets.Add(new Turret { Position = pad });
                }
                break;
            }
        }
    }

    private void UpdateSimulation(float dt)
    {
        if (_gameOver) return;

        _waveClock += dt;
        if (_waveClock >= 15f)
        {
            _waveClock = 0f;
            _wave++;
        }

        _spawnCooldown -= dt;
        if (_spawnCooldown <= 0f)
        {
            var maxHp = 45f + _wave * 18f;
            _enemies.Add(new EnemyUnit
            {
                X = _path[0].X,
                Y = _path[0].Y,
                Waypoint = 1,
                Hp = maxHp,
                MaxHp = maxHp,
                Speed = 68f + _wave * 7f
            });
            _spawnCooldown = MathF.Max(0.45f, 1.5f - _wave * 0.08f);
        }

        for (var i = _enemies.Count - 1; i >= 0; i--)
        {
            var enemy = _enemies[i];
            var target = _path[enemy.Waypoint];
            var dx = target.X - enemy.X;
            var dy = target.Y - enemy.Y;
            var dist = MathF.Sqrt(dx * dx + dy * dy);
            if (dist < 6f)
            {
                enemy.Waypoint++;
                if (enemy.Waypoint >= _path.Length)
                {
                    _enemies.RemoveAt(i);
                    _citadelHp -= 15;
                    if (_citadelHp <= 0)
                    {
                        _citadelHp = 0;
                        _gameOver = true;
                    }
                }
            }
            else
            {
                enemy.X += (dx / dist) * enemy.Speed * dt;
                enemy.Y += (dy / dist) * enemy.Speed * dt;
            }
        }

        foreach (var turret in _turrets)
        {
            turret.Cooldown = MathF.Max(0f, turret.Cooldown - dt);
            if (turret.Cooldown > 0f) continue;

            var target = _enemies.FirstOrDefault(e =>
                MathF.Sqrt((e.X - turret.Position.X) * (e.X - turret.Position.X) +
                           (e.Y - turret.Position.Y) * (e.Y - turret.Position.Y)) <= 175f);

            if (target is not null)
            {
                target.Hp -= 22f;
                turret.Cooldown = 0.42f;
                _beams.Add(new LaserBeam
                {
                    Start = turret.Position,
                    End = new PointF(target.X, target.Y),
                    Life = 0.12f
                });
                if (target.Hp <= 0f)
                {
                    _enemies.Remove(target);
                    _gold += 16;
                    _score += 120;
                }
            }
        }

        for (var i = _beams.Count - 1; i >= 0; i--)
        {
            _beams[i].Life -= dt;
            if (_beams[i].Life <= 0f) _beams.RemoveAt(i);
        }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;

        using var roadPen = new Pen(Color.FromArgb(51, 65, 85), 30f)
        {
            StartCap = LineCap.Round,
            EndCap = LineCap.Round,
            LineJoin = LineJoin.Round
        };
        g.DrawLines(roadPen, _path);

        var citadel = _path[^1];
        using var citadelBrush = new SolidBrush(Color.FromArgb(99, 102, 241));
        g.FillRectangle(citadelBrush, citadel.X - 22, citadel.Y - 28, 44, 56);

        using var padPen = new Pen(Color.FromArgb(148, 163, 184), 2f);
        using var builtPen = new Pen(Color.FromArgb(56, 189, 248), 2.5f);
        using var builtFill = new SolidBrush(Color.FromArgb(90, 14, 165, 233));

        foreach (var pad in _pads)
        {
            var built = _turrets.Any(t => t.Position == pad);
            if (built)
            {
                g.FillEllipse(builtFill, pad.X - 22, pad.Y - 22, 44, 44);
                g.DrawEllipse(builtPen, pad.X - 22, pad.Y - 22, 44, 44);
                g.FillEllipse(Brushes.LightCyan, pad.X - 7, pad.Y - 7, 14, 14);
            }
            else
            {
                g.DrawEllipse(padPen, pad.X - 22, pad.Y - 22, 44, 44);
            }
        }

        using var enemyBrush = new SolidBrush(Color.FromArgb(244, 63, 94));
        using var hpBrush = new SolidBrush(Color.FromArgb(52, 211, 153));
        foreach (var enemy in _enemies)
        {
            g.FillEllipse(enemyBrush, enemy.X - 11, enemy.Y - 11, 22, 22);
            g.FillRectangle(Brushes.DarkSlateGray, enemy.X - 14, enemy.Y - 19, 28, 4);
            g.FillRectangle(hpBrush, enemy.X - 14, enemy.Y - 19, 28 * MathF.Max(0f, enemy.Hp / enemy.MaxHp), 4);
        }

        using var beamPen = new Pen(Color.FromArgb(56, 189, 248), 3f);
        foreach (var beam in _beams)
        {
            g.DrawLine(beamPen, beam.Start, beam.End);
        }

        using var hudFont = new Font("Segoe UI", 11f, FontStyle.Bold);
        g.DrawString(
            $"IRON CITADEL [DÉMO]   Or: {_gold}   Citadelle: {_citadelHp}%   Assaut: {_wave}   Score: {_score}   (Clic = Tourelle 50 Or | R = Rejouer)",
            hudFont,
            Brushes.WhiteSmoke,
            16,
            14);

        if (_gameOver)
        {
            using var overlay = new SolidBrush(Color.FromArgb(210, 9, 13, 22));
            g.FillRectangle(overlay, ClientRectangle);
            using var bigFont = new Font("Segoe UI", 24f, FontStyle.Bold);
            g.DrawString("LA CITADELLE EST TOMBÉE — Cliquez ou appuyez sur R", bigFont, Brushes.LightCoral, 65, 230);
        }
    }

    private sealed class Turret
    {
        public PointF Position { get; init; }
        public float Cooldown { get; set; }
    }

    private sealed class EnemyUnit
    {
        public float X { get; set; }
        public float Y { get; set; }
        public int Waypoint { get; set; }
        public float Hp { get; set; }
        public float MaxHp { get; init; }
        public float Speed { get; init; }
    }

    private sealed class LaserBeam
    {
        public PointF Start { get; init; }
        public PointF End { get; init; }
        public float Life { get; set; }
    }
}
