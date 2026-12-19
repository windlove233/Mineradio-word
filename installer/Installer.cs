// SPDX-License-Identifier: GPL-3.0-only
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;

public static class Installer {
    const string Loader = "<script src=\"js/index-loader.js\"></script>";
    const string Tag = "<script src=\"js/flowlyrics.js\"></script>";
    const string Hook = "\n;try{require('./flowlyrics-nvenc.cjs')}catch(e){console.warn('FlowLyrics NVENC unavailable',e.message)}\n";
    static readonly Encoding Utf8 = new UTF8Encoding(false, true);
    // Read only the host identity and encoder settings. Ignore other package fields.
    public sealed class Metadata {
        public string name { get; set; }
        public string version { get; set; }
        public string owner { get; set; }
        public string ffmpeg { get; set; }
    }
    static Metadata Info(string file) {
        using (var data = new MemoryStream(Utf8.GetBytes(Read(file).TrimStart('\uFEFF'))))
            return (Metadata)new DataContractJsonSerializer(typeof(Metadata)).ReadObject(data);
    }
    static byte[] Config(string ffmpeg) {
        using (var data = new MemoryStream()) {
            new DataContractJsonSerializer(typeof(Dictionary<string,string>),
                new DataContractJsonSerializerSettings {UseSimpleDictionaryFormat=true})
                .WriteObject(data,new Dictionary<string,string>{{"owner","FlowLyrics"},{"ffmpeg",Path.GetFullPath(ffmpeg)}});
            return data.ToArray();
        }
    }

    static string Read(string file) {
        // Preserve the exact BOM and line endings of the host files.
        return Utf8.GetString(File.ReadAllBytes(file));
    }
    static void Require(bool ok, string reason) {
        if (!ok) throw new InvalidOperationException(reason);
    }
    static void CheckPath(string path) {
        for (string p = path; p != null; p = Path.GetDirectoryName(p)) {
            if (Directory.Exists(p) || File.Exists(p))
                Require((File.GetAttributes(p) & FileAttributes.ReparsePoint) == 0, "目录或文件包含链接，已停止操作。\n" + p);
        }
    }
    static byte[] Payload(string name) {
        return File.ReadAllBytes(Path.Combine(Path.GetDirectoryName(typeof(Installer).Assembly.Location), name));
    }
    static bool Same(string file, byte[] data) {
        return File.Exists(file) && File.ReadAllBytes(file).SequenceEqual(data);
    }
    static bool KnownBridge(string file, byte[] payload) {
        if (!File.Exists(file) || Same(file,payload)) return true;
        // The RC3 desktop module shipped with both Git line-ending settings.
        using (var sha = SHA256.Create()) {
            string hash = BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(file))).Replace("-","");
            return hash == "BBB878C1AAB3F3539B31BF895A76DD9CFAA4F8FE4270BC8B0122D7FA0D427BD6" ||
                   hash == "44C60F54ED96BC61B3B4243CE54DA585885CECCAEDF02772F8461CA08E267D82";
        }
    }
    static string AccessIssue(string file, Exception error) {
        string name = Path.GetFileName(file);
        int code = error.HResult & 0xffff;
        if (code == 32 || code == 33)
            return name + " 正在使用，请从托盘退出 Mineradio 后重试。";
        if (error is UnauthorizedAccessException) {
            if (File.Exists(file) && (File.GetAttributes(file) & FileAttributes.ReadOnly) != 0)
                return name + " 为只读，请检查文件属性。";
            return "Windows 拒绝此安装进程写入 " + name + "。请检查目录权限和 Windows 保护历史记录。";
        }
        return error.Message;
    }

    // Updating an existing file in place preserves its ACL and does not
    // require permission to replace its directory entry or merge metadata.
    sealed class Changes {
        readonly List<KeyValuePair<string,byte[]>> pending = new List<KeyValuePair<string,byte[]>>();
        public void Set(string file, byte[] bytes) {
            CheckPath(file);
            Require(!Directory.Exists(file), "目标文件被同名目录占用。\n" + file);
            if (bytes == null ? File.Exists(file) : !Same(file, bytes))
                pending.Add(new KeyValuePair<string,byte[]>(file, bytes));
        }
        static void Write(string file, byte[] bytes, bool exists, Action changed) {
            CheckPath(file);
            if (bytes == null) {
                File.Delete(file);
                changed();
                return;
            }
            // Do not truncate on open. Record undo before the first byte is
            // written, including partial writes caused by a full disk.
            using (var stream = new FileStream(file, exists ? FileMode.Open : FileMode.CreateNew,
                    FileAccess.Write, FileShare.None)) {
                changed();
                stream.Write(bytes, 0, bytes.Length);
                stream.SetLength(bytes.Length);
                stream.Flush(true);
            }
        }
        public void Commit() {
            var undo = new Stack<KeyValuePair<string,byte[]>>();
            string target = "";
            try {
                // Check every existing destination before touching the first
                // file. A lock can still appear later, so retain rollback.
                foreach (var edit in pending) {
                    target = edit.Key;
                    if (edit.Value != null && File.Exists(target)) {
                        using (File.Open(target,FileMode.Open,FileAccess.Write,FileShare.None)) {}
                    }
                }
                foreach (var edit in pending) {
                    string file = target = edit.Key;
                    var before = File.Exists(file) ? File.ReadAllBytes(file) : null;
                    Write(file, edit.Value, before != null, () =>
                        undo.Push(new KeyValuePair<string,byte[]>(file, before)));
                    Require(edit.Value == null ? !File.Exists(file) : Same(file,edit.Value), "写入校验失败。\n" + file);
                }
            } catch (Exception ex) {
                var failed = new List<string>();
                foreach (var old in undo) {
                    try {
                        Write(old.Key,old.Value,File.Exists(old.Key),delegate {});
                        if (old.Value == null ? File.Exists(old.Key) : !Same(old.Key,old.Value))
                            failed.Add(old.Key);
                    } catch { failed.Add(old.Key); }
                }
                throw new IOException(AccessIssue(target,ex) + "\n" + target + "\n错误码 0x" + ex.HResult.ToString("X8") +
                    (failed.Count == 0 ? (undo.Count == 0 ? "\n未更改文件。" : "\n已回滚本次更改。") :
                    "\n以下文件无法回滚，请检查备份。\n" + String.Join("\n",failed)));
            }
        }
    }

    public static string Run(string action, string folder, string ffmpeg) {
        bool remove = action == "remove", check = action == "check";
        Require(check || remove || action == "install" || action == "repair", "未知操作。");
        Require(!String.IsNullOrWhiteSpace(folder) && Path.IsPathRooted(folder), "请选择 Mineradio 所在目录。");
        string root = Path.GetFullPath(folder);
        string exe = Path.Combine(root,"Mineradio.exe");
        string app = Path.Combine(root,@"resources\app");
        string page = Path.Combine(app,"public");
        string js = Path.Combine(page,"js");
        string desktop = Path.Combine(app,"desktop");
        string index = Path.Combine(page,"index.html");
        string preload = Path.Combine(desktop,"preload.js");
        string plugin = Path.Combine(js,"flowlyrics.js");
        string encoder = Path.Combine(js,"flowlyrics-media.js");
        string native = Path.Combine(desktop,"flowlyrics-nvenc.cjs");
        string config = Path.Combine(desktop,"flowlyrics-encoder.json");
        string package = Path.Combine(app,"package.json");
        foreach (string file in new[]{exe,package,index,preload,plugin,encoder,native,config}) CheckPath(file);
        Require(File.Exists(exe) && File.Exists(package) && Info(package).name == "mineradio" && File.Exists(index),
            "请选择含 Mineradio.exe 的解包版 Mineradio 根目录。");
        if (!check) foreach (var p in Process.GetProcessesByName("Mineradio")) using (p) {
            if (p.HasExited) continue;
            Require(!String.Equals(p.MainModule.FileName,exe,StringComparison.OrdinalIgnoreCase),
                "请先从托盘完全退出 Mineradio，再重试。");
        }
        string html = Read(index);
        string pre = File.Exists(preload) ? Read(preload) : "";
        bool linked = html.Contains(Loader + Tag), hooked = pre.Contains(Hook);
        Require(html.Contains(Loader) && html.IndexOf(Loader) == html.LastIndexOf(Loader) &&
            !html.Replace(Loader + Tag,Loader).Contains("js/flowlyrics.js") &&
            !pre.Replace(Hook,"").Contains("flowlyrics-nvenc.cjs") && pre.IndexOf(Hook) == pre.LastIndexOf(Hook),
            "检测到不兼容或重复的插件入口，未修改文件。");
        if (!remove) {
            Require(File.Exists(Path.Combine(js,"index-loader.js")) &&
                File.Exists(Path.Combine(js,@"modules\07-fx\09-console-workspace.js")), "缺少 MR 视觉控制台文件。");
            foreach (string id in new[]{"lyric-display-mode-seg","preset-grid","fx-panel","canvas-container","bottom-bar"})
                Require(html.Contains("id=\"" + id + "\""), "当前 MR 页面不兼容，缺少 " + id);
        }
        var code = Payload("flowlyrics.js");
        var media = Payload("flowlyrics-media.js");
        var nv = Payload("flowlyrics-nvenc.cjs");
        bool hasConfig = File.Exists(config);
        Require(!hasConfig || Info(config).owner == "FlowLyrics", "已有其他程序的编码设置，未修改文件。");
        bool desktopSupported = pre.Contains("exposeInMainWorld('desktopWindow'");
        bool current = linked && Same(plugin,code) && Same(encoder,media)
            && (!desktopSupported || (hooked && Same(native,nv)));
        if (check) {
            string status = !linked && !File.Exists(plugin) ? "未安装" : current ? "已安装，版本一致" : "需要更新或修复";
            if (!current) foreach (string file in new[]{plugin,encoder,index,native,preload}) {
                if (!File.Exists(file) || (file == plugin && Same(file,code)) ||
                    (file == encoder && Same(file,media)) || (file == index && linked) ||
                    (file == native && (!desktopSupported || Same(file,nv))) ||
                    (file == preload && (!desktopSupported || hooked))) continue;
                try {
                    using (File.Open(file,FileMode.Open,FileAccess.Write,FileShare.None)) {}
                } catch (Exception ex) {
                    return AccessIssue(file,ex) + "\n错误码 0x" + ex.HResult.ToString("X8");
                }
            }
            string video = !desktopSupported ? "仅支持通用编码" : !linked && !hooked ? "可使用通用编码和可选的显卡加速" :
                !hooked || !Same(native,nv) ? "桌面导出组件需要更新或修复" :
                "显卡加速设置已移至播放器的「系统 → 片段与编码设置」。";
            return "Mineradio " + Info(package).version + "    ·    " + status + "\n" + video;
        }
        Require(!File.Exists(plugin) || File.ReadLines(plugin).Take(2).Any(l => l.Contains("FlowLyrics for Mineradio")),
            "已有无法识别的 flowlyrics.js，未修改文件。");
        Require(!File.Exists(encoder) || Same(encoder,media), "编码库与安装包不一致，请先备份并核实文件。");
        Require(KnownBridge(native,nv), "无法识别现有桌面导出组件，已停止以保护原文件。");
        var edits = new Changes();
        if (remove) {
            Require(linked || hooked || hasConfig || File.Exists(plugin) || File.Exists(encoder) || File.Exists(native), "没有找到已安装的插件。");
            if (linked) edits.Set(index, Utf8.GetBytes(html.Replace(Loader + Tag,Loader)));
            if (hooked) edits.Set(preload, Utf8.GetBytes(pre.Replace(Hook,"")));
            foreach (string file in new[]{plugin,encoder,native,config}) edits.Set(file,null);
            edits.Commit();
            return "已卸载悬浮歌词。原文件备份和播放器偏好已保留。";
        }
        if (!linked) {
            string backup = Path.Combine(page,"index.flowlyrics-original");
            if (!File.Exists(backup)) edits.Set(backup,Utf8.GetBytes(html));
        }
        edits.Set(encoder,media);
        edits.Set(plugin,code);
        Require(desktopSupported || (!hooked && String.IsNullOrEmpty(ffmpeg)), "当前 MR 桌面接口不支持 NVENC。");
        if (desktopSupported) {
            if (!String.IsNullOrEmpty(ffmpeg)) {
                Require(Path.IsPathRooted(ffmpeg) && File.Exists(ffmpeg) &&
                    String.Equals(Path.GetFileName(ffmpeg),"ffmpeg.exe",StringComparison.OrdinalIgnoreCase),
                    "请选择可信的 ffmpeg.exe 文件。");
                edits.Set(config,Config(ffmpeg));
            }
            edits.Set(native,nv);
            if (!hooked) {
                string backup = Path.Combine(desktop,"preload.flowlyrics-original");
                if (!File.Exists(backup)) edits.Set(backup,Utf8.GetBytes(pre));
                edits.Set(preload,Utf8.GetBytes(pre + Hook));
            }
        }
        if (!linked) edits.Set(index,Utf8.GetBytes(html.Replace(Loader,Loader + Tag)));
        edits.Commit();
        return (action == "repair" ? "修复完成。" : "安装完成。") + "重启 MR，在视觉控制台选择「悬浮歌词」。";
    }
}
