// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Windows.Forms;
using Microsoft.Win32;

sealed class Setup : Form {
    readonly ComboBox folder = new ComboBox();
    readonly Label status = new Label();
    readonly Color ink = Color.FromArgb(30,48,54);
    static IEnumerable<string> Locations() {
        foreach (var hive in new[]{RegistryHive.CurrentUser,RegistryHive.LocalMachine})
        foreach (var view in new[]{RegistryView.Registry64,RegistryView.Registry32}) {
            using (var root = RegistryKey.OpenBaseKey(hive,view))
            using (var list = root.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall")) {
                if (list == null) continue;
                foreach (string key in list.GetSubKeyNames()) {
                    string path = null;
                    try {
                        using (var entry = list.OpenSubKey(key)) {
                            if (entry != null && Convert.ToString(entry.GetValue("DisplayName")).StartsWith("Mineradio"))
                                path = entry.GetValue("InstallLocation") as string;
                        }
                    } catch (UnauthorizedAccessException) {}
                    if (!String.IsNullOrEmpty(path)) yield return path.TrimEnd('\\');
                }
            }
        }
        yield return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Programs\Mineradio");
        yield return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"Mineradio");
        foreach (var drive in DriveInfo.GetDrives())
            if (drive.DriveType == DriveType.Fixed) yield return Path.Combine(drive.Name,"Mineradio");
    }
    T Place<T>(T c, int x,int y,int w,int h,string text) where T:Control {
        c.SetBounds(x,y,w,h);
        c.Text = text;
        Controls.Add(c);
        return c;
    }
    void ButtonAt(string caption,int x,int y,int w,Action run,bool primary=false) {
        var b = Place(new Button(),x,y,w,36,caption);
        b.FlatStyle = FlatStyle.Flat;
        b.FlatAppearance.BorderSize = 0;
        b.BackColor = primary ? ink : Color.FromArgb(230,226,216);
        b.ForeColor = primary ? Color.White : ink;
        b.Click += delegate { run(); };
    }
    Setup() {
        Text = "FlowLyrics  ·  悬浮歌词";
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96,96);
        Font = new Font("Microsoft YaHei UI",10);
        ForeColor = ink;
        BackColor = Color.FromArgb(251,248,240);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        StartPosition = FormStartPosition.CenterScreen;
        MaximizeBox = false;
        ClientSize = new Size(592,350);
        Place(new Label(),26,18,310,46,"FlowLyrics").Font = new Font("Segoe UI",23,FontStyle.Bold);
        Place(new Label(),325,32,237,26,"悬浮歌词    /    "+Application.ProductVersion).TextAlign = ContentAlignment.MiddleRight;
        Place(new Label(),29,76,540,27,"请先从托盘退出 Mineradio。安装、更新或修复会修改播放器文件。");
        Place(new Label(),29,119,530,24,"Mineradio 目录");
        Place(folder,30,146,432,32,"");
        ButtonAt("浏览…",472,141,90,delegate {
            using (var d = new FolderBrowserDialog { Description="选择包含 Mineradio.exe 的文件夹",ShowNewFolderButton=false })
                if (d.ShowDialog(this)==DialogResult.OK) folder.Text=d.SelectedPath;
        });
        Place(status,29,198,535,74,"选择播放器目录后，可先检查安装状态。\n显卡加速可在播放器的「系统 → 片段与编码设置」中开启。");
        status.AccessibleName = "安装状态";
        ButtonAt("检查",30,286,98,()=>Run("check"));
        ButtonAt("修复",138,286,98,()=>Run("repair"));
        ButtonAt("卸载",246,286,98,()=>Run("remove"));
        ButtonAt("安装或更新",380,286,182,()=>Run("install"),true);
        folder.TextChanged += delegate { status.Text="点击「检查」查看当前目录的安装状态。"; };
        foreach (string path in Locations().Distinct(StringComparer.OrdinalIgnoreCase))
            if (File.Exists(Path.Combine(path,"Mineradio.exe"))) folder.Items.Add(path);
        if (folder.Items.Count==1) folder.SelectedIndex=0;
        if (folder.Items.Count>1) status.Text="发现多个 Mineradio，请从下拉列表选择。";
    }
    void Run(string action) {
        if (action=="remove" && MessageBox.Show(this,"从以下目录卸载 FlowLyrics 和编码模块？\n"+folder.Text,
            Text,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes) return;
        try { status.Text=Installer.Run(action,folder.Text.Trim(),""); }
        catch (Exception ex) {
            status.Text="操作未完成，请查看提示。";
            MessageBox.Show(this,ex.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Warning);
        }
    }
    [STAThread]
    static int Main(string[] args) {
        try {
            if (args.Length==0) {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new Setup());
            } else {
                if (args.Length<2 || args.Length>3) return 2;
                Installer.Run(args[0],args[1],args.Length==3 ? args[2] : "");
            }
            return 0;
        } catch (Exception ex) {
            if (args.Length==0) MessageBox.Show(ex.Message,"FlowLyrics");
            return 1;
        }
    }
}
