using Microsoft.UI.Xaml;

namespace DarbotTuner.WinUI;

public partial class App : Application
{

codex/create-darbottuner-winui-directory-and-project
    private Window? window;

    public App()
    {
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        window = new MainWindow();
=======
    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        base.OnLaunched(args);
        var window = new MainWindow();


        window.Activate();
    }
}
