// video-control.js —— 自定义视频播放控制
document.addEventListener('DOMContentLoaded', function()
{
    const video = document.getElementById('mainVideo');
    if (!video) return;

    const playPauseBtn = document.getElementById('playPauseBtn');
    const rewindBtn = document.getElementById('rewindBtn');
    const forwardBtn = document.getElementById('forwardBtn');
    const volumeSlider = document.getElementById('volumeSlider');
    const currentTimeDisplay = document.getElementById('currentTimeDisplay');
    const durationDisplay = document.getElementById('durationDisplay');

    // 播放/暂停
    playPauseBtn.addEventListener('click', function()
    {
        if (video.paused)
        {
            video.play();
            playPauseBtn.textContent = '⏸ 暂停';
        } else
        {
            video.pause();
            playPauseBtn.textContent = '▶ 播放';
        }
    });

    // 视频播放状态同步按钮文字
    video.addEventListener('play', () => { playPauseBtn.textContent = '⏸ 暂停'; });
    video.addEventListener('pause', () => { playPauseBtn.textContent = '▶ 播放'; });

    // 快退5秒
    rewindBtn.addEventListener('click', () =>
    {
        video.currentTime = Math.max(0, video.currentTime - 5);
    });

    // 快进5秒
    forwardBtn.addEventListener('click', () =>
    {
        video.currentTime = Math.min(video.duration, video.currentTime + 5);
    });

    // 音量调节
    volumeSlider.addEventListener('input', function()
    {
        video.volume = this.value;
    });

    // 更新时间显示
    video.addEventListener('timeupdate', () =>
    {
        currentTimeDisplay.textContent = formatTime(video.currentTime);
    });

    video.addEventListener('loadedmetadata', () =>
    {
        durationDisplay.textContent = formatTime(video.duration);
        volumeSlider.value = video.volume;
    });

    function formatTime(seconds)
    {
        if (isNaN(seconds)) return '00:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
    }
});