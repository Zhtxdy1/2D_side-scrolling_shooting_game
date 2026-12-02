// game.js
import { Player } from './player.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = 1080;
canvas.height = 720;

// ========== 背景图 ==========
const background = new Image();
background.src = 'assets/images/game_Background.png';

// ========== 音效管理 ==========
const sounds = 
{
    bgm: new Audio('audio/BGM.mp3'),
    shoot: new Audio('audio/枪声.mp3'),
    reload: new Audio('audio/换弹声.mp3'),
    zombieAttack: new Audio('audio/丧尸攻击.mp3')
};
sounds.bgm.loop = true;
// 快速连续射击用克隆方法
function playSound(audio)
{
    const clone = audio.cloneNode();
    clone.play().catch(() => {}); // 忽略自动播放限制的错误
}


// ========== 键鼠状态 ==========
const keys = {};
let player;
let bullets = [];
let enemies = [];
let drops = [];
let gameState = 'menu'; // 'menu', 'playing', 'over'
let score = 0;
let stats =
 {
    regularKilled: 0,
    runningKilled: 0,
    giantKilled: 0,
    medkitUsed: 0,
    ammoboxUsed: 0,
    powerupUsed: 0,
    totalDamageTaken: 0
};

let spawnTimer = 0;
let spawnInterval = 60;   // 默认60帧=1秒
let giantSpawned = false;

const WORLD_WIDTH = 1080 * 3;
let camera = { x: 0, y: 0 };

function onEnemyKilled(type)
{
    switch(type)
    {
        case 'regular': stats.regularKilled++; score += 100; break;
        case 'running': stats.runningKilled++; score += 75; break;
        case 'giant':   stats.giantKilled++;   score += 1000; break;
    }
}

// ========== 子弹类 ==========
class Bullet
{
    constructor(x, y, direction, damage)
    {
        this.x = x;
        this.y = y;
        this.width = 15;
        this.height = 5;
        this.speed = 12;
        this.direction = direction;
        this.damage = damage || 25;
        this.active = true;
    }

    update()
    {
        this.x += this.speed * this.direction;
        if (this.x < 0 || this.x > WORLD_WIDTH) this.active = false;
        
    }

    draw(ctx)
    {
        ctx.fillStyle = '#FFFF00';
        ctx.fillRect(this.x, this.y, this.width, this.height);
    }
}

// ========== 普通丧尸类 ==========
class RegularZombie
{
    constructor(x, y)
    {
        this.x = x;
        this.y = y;
        // 原帧尺寸（与玩家相同，假设1080x720）
        this.frameWidth = 1080;
        this.frameHeight = 720;
        // 显示尺寸
        this.displayWidth = 270;
        this.displayHeight = 180;
        // 移动速度
        this.speed = 2;
        // 状态：'walk', 'attack', 'death'
        this.state = 'walk';
        this.facingLeft = false; // 丧尸面向左（从右往左）

        // 行走动画
        this.walkSprite = new Image();
        this.walkSprite.src = 'assets/sprites/Regular_zombie_walk.png';
        this.walkFrameCount = 122;
        this.walkFrame = 0;
        this.walkTimer = 0;
        this.walkInterval = 4;

        // 攻击动画
        this.attackSprite = new Image();
        this.attackSprite.src = 'assets/sprites/Regular_zombie_attack.png';
        this.attackFrameCount = 80;
        this.attackFrame = 0;
        this.attackTimer = 0;
        this.attackInterval = 3;

        // 死亡动画
        this.deathSprite = new Image();
        this.deathSprite.src = 'assets/sprites/Regular_zombie_death.png';
        this.deathFrameCount = 90;
        this.deathFrame = 0;
        this.deathTimer = 0;
        this.deathInterval = 3;

        // 攻击触发距离
        this.attackRange = 5;

        this.maxHp = 100;
        this.hp = 100;
        this.attackDamage = 10;
        this.attackCooldown = 60; // 攻击冷却帧数，防止连续伤害
        this.attackCooldownCounter = 0;

        // 生命状态
        this.alive = true;
    }

    update(player)
    {
        if (!this.alive) return;

        switch (this.state)
        {
            case 'walk':
                this.walkTimer++;
                if (this.walkTimer >= this.walkInterval)
                {
                    this.walkFrame = (this.walkFrame + 1) % this.walkFrameCount;
                    this.walkTimer = 0;
                }
                // 向左移动
                this.x -= this.speed;

                // 检查与玩家的距离，进入攻击范围
                const playerCenterX = player.x + player.displayWidth / 2;
                const myCenterX = this.x + this.displayWidth / 2;
                const dist = Math.abs(playerCenterX - myCenterX);
                if (dist < this.attackRange)
                {
                    this.state = 'attack';
                    this.attackFrame = 0;
                    this.attackTimer = 0;
                }
                break;

            case 'attack':
                this.attackTimer++;
                if (this.attackTimer >= this.attackInterval)
                {
                    this.attackFrame++;
                    this.attackTimer = 0;
                    if (this.attackCooldownCounter > 0) this.attackCooldownCounter--;
                    // 在特定帧造成伤害，比如每次攻击动画的某帧
                    if (this.attackFrame === 80 && this.attackCooldownCounter <= 0) // 假设第30帧造成伤害
                    {
                        if (this.isPlayerInRange(player)) player.takeDamage(this.attackDamage);
                        this.attackCooldownCounter = this.attackCooldown;
                        window.playSound(window.gameSounds.zombieAttack);
                    }
                    if (this.attackFrame >= this.attackFrameCount)
                    {
                        this.state = 'walk'; // 或 'run'
                        this.attackFrame = 0;
                    }
                }
                break;
            case 'death':
                this.deathTimer++;
                if (this.deathTimer >= this.deathInterval)
                {
                    this.deathFrame++;
                    this.deathTimer = 0;
                    if (this.deathFrame >= this.deathFrameCount)
                    {
                        this.alive = false; // 死亡动画播完，标记移除
                    }
                }
                break;
        }

        // 超出左边界则移除
        if (this.x + this.displayWidth < 0)
        {
            this.alive = false;
        }
    }

    draw(ctx)
    {
        if (!this.alive) return;

        ctx.save();
        let sprite, frameIndex;
        if (this.state === 'walk')
        {
            sprite = this.walkSprite;
            frameIndex = this.walkFrame;
        }
        else if (this.state === 'attack')
        {
            sprite = this.attackSprite;
            frameIndex = this.attackFrame;
        }
        else if (this.state === 'death')
        {
            sprite = this.deathSprite;
            frameIndex = this.deathFrame;
        }

        // 丧尸默认面向右
        if (this.facingLeft)
        {
            ctx.translate(this.x + this.displayWidth, this.y);
            ctx.scale(-1, 1);
            ctx.drawImage(sprite, frameIndex * this.frameWidth, 0, this.frameWidth, this.frameHeight, 0, 0, this.displayWidth, this.displayHeight);
        }
        else
        {
            ctx.drawImage(sprite, frameIndex * this.frameWidth, 0, this.frameWidth, this.frameHeight, this.x, this.y, this.displayWidth, this.displayHeight);
        }
        ctx.restore();
    }

    // 碰撞检测用
    getBounds()
    {
        return {
            x: this.x,
            y: this.y,
            width: this.displayWidth,
            height: this.displayHeight
        };
    }

    // 受到攻击,扣血
    takeDamage(amount)
    {
        if (this.state === 'death' || this.state === 'first_death' || this.state === 'complete_death') return;
        this.hp -= amount;
        if (this.hp <= 0)
        {
            this.hp = 0;
            this.state = 'death';
            this.deathFrame = 0;
            this.deathTimer = 0;
            spawnDrop(this.x + this.displayWidth/2, this.y + this.displayHeight/2);
            onEnemyKilled('regular');
        }
    }

    isPlayerInRange(player)
    {
        const pb = { x: player.x, y: player.y, width: player.displayWidth, height: player.displayHeight };
        const eb = this.getBounds();
        return (pb.x < eb.x + eb.width && pb.x + pb.width > eb.x &&
                pb.y < eb.y + eb.height && pb.y + pb.height > eb.y);
    }

}

class RunningZombie
{
    constructor(x, y)
    {
        this.x = x;
        this.y = y;
        this.frameWidth = 1080;    // 根据实际雪碧图调整
        this.frameHeight = 720;
        this.displayWidth = 270;
        this.displayHeight = 180;
        this.speed = 3;            // 更快
        this.state = 'run';        // 用 run 代替 walk
        this.facingLeft = false;

        this.runSprite = new Image();
        this.runSprite.src = 'assets/sprites/Running_Zombie_run.png';
        this.runFrameCount = 25;
        this.runFrame = 0;
        this.runTimer = 0;
        this.runInterval = 4;

        this.attackSprite = new Image();
        this.attackSprite.src = 'assets/sprites/Running_Zombie_attack.png';
        this.attackFrameCount = 80;
        this.attackFrame = 0;
        this.attackTimer = 0;
        this.attackInterval = 3;

        this.deathSprite = new Image();
        this.deathSprite.src = 'assets/sprites/Running_Zombie_death.png';
        this.deathFrameCount = 90;
        this.deathFrame = 0;
        this.deathTimer = 0;
        this.deathInterval = 3;

        this.attackRange = 5;

        this.maxHp = 75;
        this.hp = 75;
        this.attackDamage = 25;
        this.attackCooldown = 60; // 攻击冷却帧数，防止连续伤害
        this.attackCooldownCounter = 0;

        this.alive = true;
    }

    update(player)
    {
        if (!this.alive) return;
        switch (this.state)
        {
            case 'run':
                this.runTimer++;
                if (this.runTimer >= this.runInterval)
                {
                    this.runFrame = (this.runFrame + 1) % this.runFrameCount;
                    this.runTimer = 0;
                }
                this.x -= this.speed;
                const playerCenterX = player.x + player.displayWidth / 2;
                const myCenterX = this.x + this.displayWidth / 2;
                if (Math.abs(playerCenterX - myCenterX) < this.attackRange)
                {
                    this.state = 'attack';
                    this.attackFrame = 0;
                    this.attackTimer = 0;
                }
                break;
            case 'attack':
                this.attackTimer++;
                if (this.attackTimer >= this.attackInterval)
                {
                    this.attackFrame++;
                    this.attackTimer = 0;
                    if (this.attackCooldownCounter > 0) this.attackCooldownCounter--;
                    // 在特定帧造成伤害，比如每次攻击动画的某帧
                    if (this.attackFrame === 80 && this.attackCooldownCounter <= 0) // 假设第30帧造成伤害
                    {
                        if (this.isPlayerInRange(player)) player.takeDamage(this.attackDamage);
                        this.attackCooldownCounter = this.attackCooldown;
                        window.playSound(window.gameSounds.zombieAttack);
                    }
                    if (this.attackFrame >= this.attackFrameCount)
                    {
                        this.state = 'run'; // 或 'run'
                        this.attackFrame = 0;
                    }
                }
                break;
            case 'death':
                this.deathTimer++;
                if (this.deathTimer >= this.deathInterval)
                {
                    this.deathFrame++;
                    this.deathTimer = 0;
                    if (this.deathFrame >= this.deathFrameCount) this.alive = false;
                }
                break;
        }
        if (this.x + this.displayWidth < 0) this.alive = false;
    }

    draw(ctx)
    {
        if (!this.alive) return;
        ctx.save();
        let sprite, frameIndex;
        if (this.state === 'run')
        {
            sprite = this.runSprite;
            frameIndex = this.runFrame;
        }
        else if (this.state === 'attack')
        {
            sprite = this.attackSprite;
            frameIndex = this.attackFrame;
        }
        else if (this.state === 'death')
        {
            sprite = this.deathSprite;
            frameIndex = this.deathFrame;
        }
        if (this.facingLeft)
        {
            ctx.translate(this.x + this.displayWidth, this.y);
            ctx.scale(-1, 1);
            ctx.drawImage(sprite, frameIndex * this.frameWidth, 0, this.frameWidth, this.frameHeight, 0, 0, this.displayWidth, this.displayHeight);
        }
        else
        {
            ctx.drawImage(sprite, frameIndex * this.frameWidth, 0, this.frameWidth, this.frameHeight, this.x, this.y, this.displayWidth, this.displayHeight);
        }
        ctx.restore();
    }

    getBounds()
    {
        return { x: this.x, y: this.y, width: this.displayWidth, height: this.displayHeight };
    }

    takeDamage(amount)
    {
        if (this.state === 'death' || this.state === 'first_death' || this.state === 'complete_death') return;
        this.hp -= amount;
        if (this.hp <= 0)
        {
            this.hp = 0;
            this.state = 'death';
            this.deathFrame = 0;
            this.deathTimer = 0;
            spawnDrop(this.x + this.displayWidth/2, this.y + this.displayHeight/2);
            onEnemyKilled('running');
        }
    }

    isPlayerInRange(player)
    {
        const pb = { x: player.x, y: player.y, width: player.displayWidth, height: player.displayHeight };
        const eb = this.getBounds();
        return (pb.x < eb.x + eb.width && pb.x + pb.width > eb.x &&
                pb.y < eb.y + eb.height && pb.y + pb.height > eb.y);
    }

}


class GiantZombie
{
    constructor(x, y)
    {
        this.x = x;
        this.y = y;
        this.frameWidth = 1080;
        this.frameHeight = 720;
        this.displayWidth = 400;   // 体型更大
        this.displayHeight = 260;
        this.speed = 1;            // 移动慢
        this.state = 'walk';
        this.facingLeft = false;
        this.phase = 1;            // 1: walk, 2: run

        // 第一形态动画
        this.walkSprite = new Image();
        this.walkSprite.src = 'assets/sprites/Giant_Zombie_walk.png';
        this.walkFrameCount = 122;
        this.walkFrame = 0;
        this.walkTimer = 0;
        this.walkInterval = 4;

        // 第二形态动画
        this.runSprite = new Image();
        this.runSprite.src = 'assets/sprites/Giant_Zombie_run.png';
        this.runFrameCount = 25;
        this.runFrame = 0;
        this.runTimer = 0;
        this.runInterval = 4;

        // 攻击动画（共用80帧）
        this.attackSprite = new Image();
        this.attackSprite.src = 'assets/sprites/Giant_Zombie_attack.png';
        this.attackFrameCount = 80;
        this.attackFrame = 0;
        this.attackTimer = 0;
        this.attackInterval = 3;

        // 第一次死亡动画
        this.firstDeathSprite = new Image();
        this.firstDeathSprite.src = 'assets/sprites/Giant_Zombie_first_death.png';
        this.firstDeathFrameCount = 209;
        this.firstDeathFrame = 0;
        this.firstDeathTimer = 0;
        this.firstDeathInterval = 3;

        // 最终死亡动画
        this.completeDeathSprite = new Image();
        this.completeDeathSprite.src = 'assets/sprites/Giant_Zombie_complete_death.png';
        this.completeDeathFrameCount = 90;
        this.completeDeathFrame = 0;
        this.completeDeathTimer = 0;
        this.completeDeathInterval = 3;

        this.attackRange = 10;

        this.maxHp = 1000;
        this.hp = 1000;
        this.attackDamage = 25;
        this.attackCooldown = 60; // 攻击冷却帧数，防止连续伤害
        this.attackCooldownCounter = 0;

        this.alive = true;
    }

    update(player)
    {
        if (!this.alive) return;
        switch (this.state)
        {
            case 'walk':
                this.walkTimer++;
                if (this.walkTimer >= this.walkInterval)
                {
                    this.walkFrame = (this.walkFrame + 1) % this.walkFrameCount;
                    this.walkTimer = 0;
                }
                this.x -= this.speed;
                if (this.isPlayerInRange(player)) this.enterAttack();
                break;
            case 'run':
                this.runTimer++;
                if (this.runTimer >= this.runInterval)
                {
                    this.runFrame = (this.runFrame + 1) % this.runFrameCount;
                    this.runTimer = 0;
                }
                this.x -= this.speed * 2; // 第二阶段稍快
                if (this.isPlayerInRange(player)) this.enterAttack();
                break;
            case 'attack':
                this.attackTimer++;
                if (this.attackTimer >= this.attackInterval)
                {
                    this.attackFrame++;
                    this.attackTimer = 0;
                    if (this.attackCooldownCounter > 0) this.attackCooldownCounter--;
                    // 在特定帧造成伤害，比如每次攻击动画的某帧
                    if (this.attackFrame === 80 && this.attackCooldownCounter <= 0) // 假设第30帧造成伤害
                    {
                        if (this.isPlayerInRange(player)) player.takeDamage(this.attackDamage);
                        this.attackCooldownCounter = this.attackCooldown;
                        window.playSound(window.gameSounds.zombieAttack);
                    }
                    if (this.attackFrame >= this.attackFrameCount)
                    {
                        // 攻击结束，根据阶段返回移动
                        this.state = this.phase === 1 ? 'walk' : 'run';
                        this.attackFrame = 0;
                    }
                }
                break;
            case 'first_death':
                this.firstDeathTimer++;
                if (this.firstDeathTimer >= this.firstDeathInterval)
                {
                    this.firstDeathFrame++;
                    this.firstDeathTimer = 0;
                    if (this.firstDeathFrame >= this.firstDeathFrameCount)
                    {
                        // 复活进入第二形态
                        this.phase = 2;
                        this.state = 'run';
                        this.runFrame = 0;
                        this.firstDeathFrame = 0;
                        // 可选：回血或改变属性
                        this.attackDamage = 50; // 第二阶段更强
                    }
                }
                break;
            case 'complete_death':
                this.completeDeathTimer++;
                if (this.completeDeathTimer >= this.completeDeathInterval)
                {
                    this.completeDeathFrame++;
                    this.completeDeathTimer = 0;
                    if (this.completeDeathFrame >= this.completeDeathFrameCount)
                    {
                        this.alive = false;
                    }
                }
                break;
        }
        if (this.x + this.displayWidth < 0) this.alive = false;
    }

    isPlayerInRange(player)
    {
        const pb = { x: player.x, y: player.y, width: player.displayWidth, height: player.displayHeight };
        const eb = this.getBounds();
        return (pb.x < eb.x + eb.width && pb.x + pb.width > eb.x &&
                pb.y < eb.y + eb.height && pb.y + pb.height > eb.y);
    }

    enterAttack()
    {
        this.state = 'attack';
        this.attackFrame = 0;
        this.attackTimer = 0;
    }

    draw(ctx)
    {
        if (!this.alive) return;
        ctx.save();
        let sprite, frameIndex;
        switch (this.state)
        {
            case 'walk':
                sprite = this.walkSprite;
                frameIndex = this.walkFrame;
                break;
            case 'run':
                sprite = this.runSprite;
                frameIndex = this.runFrame;
                break;
            case 'attack':
                sprite = this.attackSprite;
                frameIndex = this.attackFrame;
                break;
            case 'first_death':
                sprite = this.firstDeathSprite;
                frameIndex = this.firstDeathFrame;
                break;
            case 'complete_death':
                sprite = this.completeDeathSprite;
                frameIndex = this.completeDeathFrame;
                break;
        }
        if (this.facingLeft)
        {
            ctx.translate(this.x + this.displayWidth, this.y);
            ctx.scale(-1, 1);
            ctx.drawImage(sprite, frameIndex * this.frameWidth, 0, this.frameWidth, this.frameHeight, 0, 0, this.displayWidth, this.displayHeight);
        }
        else
        {
            ctx.drawImage(sprite, frameIndex * this.frameWidth, 0, this.frameWidth, this.frameHeight, this.x, this.y, this.displayWidth, this.displayHeight);
        }
        ctx.restore();
    }

    getBounds()
    {
        return { x: this.x, y: this.y, width: this.displayWidth, height: this.displayHeight };
    }

    takeDamage(amount) 
    {
        if (this.state === 'death' || this.state === 'first_death' || this.state === 'complete_death') return;
        this.hp -= amount;
        
        if (this.hp <= 0) 
        {
            if (this.phase === 1) 
            {
                // 第一阶段 → 复活进入二阶段
                this.hp = 1000;
                this.state = 'first_death';
                this.firstDeathFrame = 0;
                this.firstDeathTimer = 0;
                this.phase = 2;
                this.attackDamage = 50;
            } else 
            {
                // 第二阶段 → 彻底死亡
                this.state = 'complete_death';
                this.completeDeathFrame = 0;
                this.completeDeathTimer = 0;
                onEnemyKilled('giant');
            }
        }
    }
}

class DropItem
{
    constructor(x, y, type)
    {
        this.x = x;
        this.y = y;
        this.type = type; // 'medkit', 'ammobox', 'powerup'
        this.width = 25;
        this.height = 25;
        this.active = true;
        this.glow = 0;
    }

    update()
    {
        // 简单的浮动光效（可选）
        this.glow += 0.1;
    }

    draw(ctx)
    {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(this.x - this.width/2, this.y - this.height/2, this.width, this.height);
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        switch (this.type)
        {
            case 'medkit':
                ctx.fillStyle = '#ff4d4d';
                ctx.fillText('+', this.x, this.y + 5);
                break;
            case 'ammobox':
                ctx.fillStyle = '#ffd700';
                ctx.fillText('弹', this.x, this.y + 5);
                break;
            case 'powerup':
                ctx.fillStyle = '#ff00ff';
                ctx.fillText('力', this.x, this.y + 5);
                break;
        }
        ctx.restore();
    }
}


// ========== 游戏初始化 ==========
function init()
{
    const groundY = canvas.height ; // 实体底部统一Y坐标
    player = new Player(100, groundY ); // 180为角色显示高度

    // 键盘事件
    window.addEventListener('keydown', e =>
    {
        keys[e.code] = true;
        if (e.code === 'Space')
        {
            e.preventDefault();
            player.jump();
        }
        if (e.code === 'KeyR')
        {
            e.preventDefault();
            player.reload();
        }
        if (e.code === 'Digit1') { player.selectSlot(0); e.preventDefault(); }
        if (e.code === 'Digit2') { player.selectSlot(1); e.preventDefault(); }
        if (e.code === 'Digit3') { player.selectSlot(2); e.preventDefault(); }
        if (e.code === 'Digit4') { player.selectSlot(3); e.preventDefault(); }
        

        e.preventDefault();
    });

    window.addEventListener('keyup', e =>
    {
        keys[e.code] = false;
        e.preventDefault();
    });

    //监听鼠标
    canvas.addEventListener('mousedown', (e) =>
    {

        if (e.button !== 0) return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const mouseX = (e.clientX - rect.left) * scaleX;
        const mouseY = (e.clientY - rect.top) * scaleY;

        if (gameState === 'over')
        {
            // 检测按钮点击
            const btnY = (canvas.height/2 + 60 + 30) + 50; // 对应drawGameOver中barBaseY + 50
            if (mouseY > btnY && mouseY < btnY + 40)
            {
                if (mouseX > canvas.width/2 - 120 && mouseX < canvas.width/2 - 20)
                {
                    restartGame();
                }
                else if (mouseX > canvas.width/2 + 20 && mouseX < canvas.width/2 + 120)
                {
                    window.location.href = 'index.html';
                }
            }
            return;
        }

        if (e.button === 0)
            {
                e.preventDefault();
                if (player.selectedSlot === 0)
                {
                    // 枪械射击
                    player.shoot();
                    if (!player._shootInterval)
                    {
                        player._shootInterval = setInterval(() => player.shoot(), 10);
                    }
                }
                else
                {
                    // 使用道具
                    player.useSelectedItem();
                }
            }
    });

    canvas.addEventListener('mouseup', (e) =>
    {
        if (e.button === 0)
        {
            clearInterval(player._shootInterval);
            player._shootInterval = null;
        }
    });

    canvas.addEventListener('mouseleave', () =>
    {
        clearInterval(player._shootInterval);
        player._shootInterval = null;
    });

    window.gameSounds = sounds;
    window.playSound = playSound;
    
}

function spawnRegularZombie(x)
{
    const groundY = canvas.height;
    enemies.push(new RegularZombie(x, groundY - 180));
}

function spawnRunningZombie(x)
{
    const groundY = canvas.height;
    enemies.push(new RunningZombie(x, groundY - 180));
}

function spawnGiantZombie(x)
{
    const groundY = canvas.height;
    enemies.push(new GiantZombie(x, groundY - 260));
}

function spawnDrop(x, y)
{
    const rand = Math.random();
    if (rand < 0.2)
    {
        drops.push(new DropItem(x, y, 'medkit'));
    }
    else if (rand < 0.3) // 0.2 + 0.15 = 0.35
    {
        drops.push(new DropItem(x, y, 'ammobox'));
    }
    else if (rand < 0.35)  // 0.35 + 0.05 = 0.4
    {
        drops.push(new DropItem(x, y, 'powerup'));
    }
}

// ========== 游戏循环 ==========
function gameLoop()
{
    update();
    render();
    requestAnimationFrame(gameLoop);
}

function update()
{
    player.update(keys);

    // 限制玩家在世界边界内
    player.x = Math.max(0, Math.min(player.x, WORLD_WIDTH - player.displayWidth));

    // 处理射击生成子弹
    if (player.hasPendingBullet())
    {
        const bulletX = player.facingRight ? player.x + player.displayWidth : player.x - 15;
        const bulletY = player.y + player.displayHeight * 0.45;
        bullets.push(new Bullet(bulletX-160, bulletY-8, player.facingRight ? 1 : -1, player.damage));
        playSound(sounds.shoot);
    }

    // 更新子弹
    bullets.forEach(b => b.update());
    bullets = bullets.filter(b => b.active);

    // 更新敌人
    enemies.forEach(e => e.update(player));

    // 玩家与敌人碰撞检测
    if (!player.isDead)
    {
        for (let enemy of enemies)
        {
            if (!enemy.alive || enemy.state === 'death' || enemy.state === 'first_death' || enemy.state === 'complete_death') continue;
            const pb = {
                x: player.x,
                y: player.y,
                width: player.displayWidth,
                height: player.displayHeight
            };
            const eb = enemy.getBounds();
            if (pb.x < eb.x + eb.width &&
                pb.x + pb.width > eb.x &&
                pb.y < eb.y + eb.height &&
                pb.y + pb.height > eb.y)
            {
                player.takeDamage(enemy.attackDamage)
                break;
            }
        }
    }


    // 子弹与敌人碰撞检测
    for (let i = bullets.length - 1; i >= 0; i--)
    {
        const bullet = bullets[i];
        for (let j = enemies.length - 1; j >= 0; j--)
        {
            const enemy = enemies[j];
            if (!enemy.alive || enemy.state === 'death') continue;
            const eb = enemy.getBounds();
            if (bullet.x < eb.x + eb.width &&
                bullet.x + bullet.width > eb.x &&
                bullet.y < eb.y + eb.height &&
                bullet.y + bullet.height > eb.y)
            {
                // 碰撞！
                bullet.active = false;
                enemy.takeDamage(bullet.damage);
                break; // 一颗子弹只打一个敌人
            }
        }
    }

    // 移除死亡动画播完的敌人
    enemies = enemies.filter(e => e.alive);

    // 更新掉落物
    drops.forEach(d => d.update());

    // 玩家拾取掉落物
    for (let i = drops.length - 1; i >= 0; i--)
    {
        const d = drops[i];
        const pb = { x: player.x, y: player.y, width: player.displayWidth, height: player.displayHeight };
        const db = { x: d.x - d.width/2, y: d.y - d.height/2, width: d.width, height: d.height };
        if (pb.x < db.x + db.width &&
            pb.x + pb.width > db.x &&
            pb.y < db.y + db.height &&
            pb.y + pb.height > db.y)
        {
            // 拾取
            player.items[d.type] = (player.items[d.type] || 0) + 1;
            drops.splice(i, 1);
        }
    }

    if (gameState === 'playing')
        {
            updateCamera();
            handleSpawning();
            if ((player.isDead && player.deathComplete) || score >= 10000)
            {
                gameState = 'over';
                clearInterval(player._shootInterval);
                player._shootInterval = null;
                //游戏结束时停止背景音乐
                sounds.bgm.pause();
                sounds.bgm.currentTime = 0;
            }
        }

}

    function drawUI()
    {
        // ========== 玩家血量与弹药（左上角） ==========
        const playerBarX = 20;
        const playerBarY = 20;
        const barWidth = 260;
        const barHeight = 20;
        const textOffsetY = 16;

        // 背景面板
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(playerBarX - 5, playerBarY - 5, barWidth + 70, 60);

        // 血量条
        ctx.fillStyle = '#333';
        ctx.fillRect(playerBarX, playerBarY, barWidth, barHeight);
        const hpPercent = player.hp / player.maxHp;
        ctx.fillStyle = '#e03030';
        ctx.fillRect(playerBarX, playerBarY, barWidth * hpPercent, barHeight);
        ctx.font = 'bold 14px Arial';
        ctx.fillStyle = '#fff';
        ctx.fillText(`HP: ${player.hp}/${player.maxHp}`, playerBarX + 5, playerBarY + textOffsetY - 2);

        // 弹药显示
        const ammoY = playerBarY + barHeight + 8;
        ctx.fillStyle = '#222';
        ctx.fillRect(playerBarX, ammoY, barWidth, barHeight);
        ctx.font = 'bold 14px Arial';
        ctx.fillStyle = '#ffd700';
        ctx.fillText(`弹药: ${player.currentMagazine}/${player.currentReserve}`, playerBarX + 5, ammoY + textOffsetY - 2);

        // ========== 丧尸头顶血量 ==========
        enemies.forEach(enemy =>
        {
            if (!enemy.alive || enemy.state.includes('death')) return; // 死亡状态不显示
            if (enemy instanceof GiantZombie && enemy.state === 'first_death') return; // 第一次死亡过渡不显示

            const headX = enemy.x + enemy.displayWidth / 2;
            const headY = enemy.y - 15;
            const nameText = enemy instanceof GiantZombie ? 'BOSS' : 
                            enemy instanceof RunningZombie ? '奔跑' : '普通';
            const hpText = `${enemy.hp}/${enemy.maxHp}`;
            const fullText = `${nameText} ${hpText}`;

            // 背景条
            ctx.font = '12px Arial';
            const textMetrics = ctx.measureText(fullText);
            const boxWidth = textMetrics.width + 12;
            const boxHeight = 18;
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(headX - boxWidth/2, headY - boxHeight, boxWidth, boxHeight);

            // 文本
            ctx.fillStyle = '#fff';
            ctx.fillText(fullText, headX - textMetrics.width/2, headY - 5);
        });

        // ========== 道具栏UI（玩家血条右侧） ==========
        const itemsStartX = playerBarX + barWidth + 90;
        const itemsY = playerBarY + 10;
        const slotSize = 45;
        const slots = [
            { label: '1', icon: '枪', count: 0 },
            { label: '2', icon: '医', count: player.items.medkit },
            { label: '3', icon: '弹', count: player.items.ammobox },
            { label: '4', icon: '力', count: player.items.powerup }
        ];

        slots.forEach((slot, index) =>
        {
            const sx = itemsStartX + index * (slotSize + 8);
            // 高亮选中槽
            if (player.selectedSlot === index) ctx.strokeStyle = '#FFD700'; else ctx.strokeStyle = '#555';
            ctx.lineWidth = 2;
            ctx.strokeRect(sx, itemsY, slotSize, slotSize);
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(sx, itemsY, slotSize, slotSize);

            // 图标（简单文字）
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 16px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(slot.icon, sx + slotSize/2, itemsY + 28);

            // 数量（右下角）
            if (index !== 0) // 枪械不显示数量
            {
                ctx.font = 'bold 11px Arial';
                ctx.fillText(slot.count, sx + slotSize - 10, itemsY + slotSize - 5);
            }
        });

    }

    function drawGameOver(ctx)
{
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#b3ff6b';
    ctx.font = 'bold 36px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('游戏结束', canvas.width/2, 80);
    ctx.font = '20px Arial';
    ctx.fillStyle = '#fff';
    ctx.fillText(`总得分：${score}`, canvas.width/2, 130);

    const statsText = [
        `击杀普通丧尸：${stats.regularKilled}`,
        `击杀奔跑丧尸：${stats.runningKilled}`,
        `击杀巨型丧尸：${stats.giantKilled}`,
        `医疗包使用：${stats.medkitUsed}`,
        `弹药箱使用：${stats.ammoboxUsed}`,
        `力量药剂使用：${stats.powerupUsed}`,
        `受到总伤害：${stats.totalDamageTaken}`
    ];
    ctx.font = '18px Arial';
    let yOffset = 180;
    statsText.forEach(text =>
    {
        ctx.fillText(text, canvas.width/2, yOffset);
        yOffset += 30;
    });

    // 柱状图（击杀数对比）
    const barStartX = canvas.width/2 - 150;
    const barBaseY = yOffset + 60;
    const maxKill = Math.max(stats.regularKilled, stats.runningKilled, stats.giantKilled, 1);
    const barWidth = 80;
    const colors = ['#ff4d4d', '#ffd700', '#ff00ff'];
    const labels = ['普通', '奔跑', 'BOSS'];
    const kills = [stats.regularKilled, stats.runningKilled, stats.giantKilled];

    for (let i = 0; i < 3; i++)
    {
        const barHeight = (kills[i] / maxKill) * 150;
        ctx.fillStyle = colors[i];
        ctx.fillRect(barStartX + i*100, (barBaseY - barHeight), barWidth, barHeight);
        ctx.fillStyle = '#fff';
        ctx.font = '14px Arial';
        ctx.fillText(labels[i], barStartX + i*100 + barWidth/2, barBaseY + 20);
        ctx.fillText(kills[i], barStartX + i*100 + barWidth/2, barBaseY - barHeight - 5);
    }

    // 按钮
    ctx.fillStyle = '#2d5a2d';
    ctx.fillRect(canvas.width/2 - 120, barBaseY + 50, 100, 40);
    ctx.fillRect(canvas.width/2 + 20, barBaseY + 50, 100, 40);
    ctx.fillStyle = '#fff';
    ctx.font = '18px Arial';
    ctx.fillText('重新开始', canvas.width/2 - 70, barBaseY + 75);
    ctx.fillText('返回主页', canvas.width/2 + 70, barBaseY + 75);
}

function render()
{
    if (gameState === 'over')
    {
        drawGameOver(ctx);
        return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    // 背景（拉伸至世界宽度，随摄像机移动）
    ctx.drawImage(background, 0, 0, WORLD_WIDTH, canvas.height);

    // 游戏实体
    enemies.forEach(e => e.draw(ctx));
    player.draw(ctx);
    bullets.forEach(b => b.draw(ctx));
    drops.forEach(d => d.draw(ctx));

    ctx.restore();

    // UI（固定在屏幕上）
    drawUI();
}

function startGame()
{
    // 清空旧数据
    enemies = [];
    bullets = [];
    drops = [];
    score = 0;
    stats = {
        regularKilled: 0,
        runningKilled: 0,
        giantKilled: 0,
        medkitUsed: 0,
        ammoboxUsed: 0,
        powerupUsed: 0,
        totalDamageTaken: 0
    };

    spawnTimer = 0;
    spawnInterval = 60;
    giantSpawned = false;

    camera.x = 0;
    //启动背景音乐
    sounds.bgm.currentTime = 0;
    sounds.bgm.play().catch(() => {});

    // 重新创建玩家（确保 stats 引用正确）
    const groundY = canvas.height
    player = new Player(100, groundY - 180, stats);
    // 绑定事件已在 init 中完成，无需重复
    gameState = 'playing';
    gameLoop();
}

function restartGame()
{
    enemies = [];
    bullets = [];
    drops = [];
    score = 0;
    stats = 
    {
        regularKilled: 0,
        runningKilled: 0,
        giantKilled: 0,
        medkitUsed: 0,
        ammoboxUsed: 0,
        powerupUsed: 0,
        totalDamageTaken: 0
    };

    spawnTimer = 0;
    spawnInterval = 60;
    giantSpawned = false;

    camera.x = 0;
    //结束背景音乐
    sounds.bgm.currentTime = 0;
    sounds.bgm.play().catch(() => {});

    const groundY = canvas.height;
    player = new Player(100, groundY - 180, stats);
    gameState = 'playing';
}

function handleSpawning()
{
    if (score >= 9000)
    {
        if (!giantSpawned)
        {
            const spawnX = camera.x + canvas.width + 50;
            spawnGiantZombie(spawnX);
            giantSpawned = true;
        }
        return;
    }

    // 动态调整间隔与类型
    if (score < 1000)
    {
        spawnInterval = 90;
        spawnTimer++;
        if (spawnTimer >= spawnInterval)
        {
            spawnTimer = 0;
            const spawnX = camera.x + canvas.width + 50;
            spawnRegularZombie(spawnX);
        }
    }
    else // 1000 <= score < 9000
    {
        spawnInterval = 150;
        spawnTimer++;
        if (spawnTimer >= spawnInterval)
        {
            spawnTimer = 0;
            const spawnX = camera.x + canvas.width + 50;
            if (Math.random() < 0.5)
                spawnRegularZombie(spawnX);
            else
                spawnRunningZombie(spawnX);
        }
    }
}

function updateCamera()
{
    // 玩家中心位置
    const playerCenterX = player.x + player.displayWidth / 2;
    // 目标位置：让玩家位于画布中央偏左（可调整）
    const targetX = playerCenterX - canvas.width * 0.4; // 偏左，可看到右侧
    camera.x += (targetX - camera.x) * 0.1; // 平滑跟随
    // 边界限制
    camera.x = Math.max(0, Math.min(camera.x, WORLD_WIDTH - canvas.width));
}


// ========== 启动条件 ==========
document.getElementById('startGameBtn').addEventListener('click', () =>
    {
        document.getElementById('gameStartPanel').style.display = 'none';
        document.getElementById('gameCanvas').style.display = 'block';
        init();
        startGame();
    });