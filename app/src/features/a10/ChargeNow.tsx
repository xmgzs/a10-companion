import { useMemo } from 'react';
import { SettingsPage } from '../settings/SettingsPage';
import { useModelContext } from '../context';
import { useCommands } from '../vehicle/commands';
import {
  amapVehicleScope, openDrivingDirections, placeDistance, useNearbyChargingStations,
} from '../vehicle/amapServices';
import type { ChargingStation } from '../vehicle/amapServices';
import { mapPoint } from '../vehicle/mapPoint';
import { usePreheatSchedules } from '../vehicle/chargeSchedules';
import { ChildPageLink } from '../../ui/pageNavigation';
import { Icon } from '../../ui/Icon';
import { stamp } from '../../ui/components';
import './a10.css';

/** 电池温度低于该值且未加热时，提示用户充电前先预热。 */
const COLD_BATTERY_C = 10;

const DEMO_STATIONS: ChargingStation[] = [
  { id: 'demo-1', name: '滴滴充电·紫竹国际快充站', address: '芳甸路1088号紫竹国际大厦 B2 层', point: { lat: 31.2033, lon: 121.5578 }, distanceM: 404, brand: '滴滴充电', openTime: '24 小时营业', rating: '3.6', powerLevel: '快充' },
  { id: 'demo-2', name: '理想超充·喜马拉雅中心站', address: '花木街道石楠路证大喜马拉雅中心', point: { lat: 31.2135, lon: 121.5548 }, distanceM: 635, brand: '理想超充', openTime: '24 小时营业', rating: '3.8', powerLevel: '超充' },
  { id: 'demo-3', name: '极氪能源·花木路极充站', address: '浦东新区花木路 · 快充 4 桩', point: { lat: 31.2162, lon: 121.5602 }, distanceM: 980, brand: '极氪能源', openTime: '06:00-24:00', rating: '4.5', powerLevel: '超充' },
];

const num = (v: number | null | undefined, digits = 0) => v == null ? '未上报' : v.toFixed(digits);
const distanceText = (m: number) => m >= 1000 ? (m / 1000).toFixed(1) + ' km' : Math.round(m) + ' m';

export function ChargeNow() {
  const m = useModelContext();
  const command = useCommands();
  const cur = m.current;
  const permitted = m.canSee('location');
  const rawPoint = permitted && cur.location && cur.location.coordinate !== 'unknown' ? mapPoint(cur.location) : null;
  const point = useMemo(() => rawPoint, [rawPoint?.lat, rawPoint?.lon]);

  const stations = useNearbyChargingStations(point, !m.simulated && permitted && !!point);
  const realList = stations.stations;
  const list = m.simulated ? [...DEMO_STATIONS].sort((a, b) => a.distanceM - b.distanceM) : realList;

  const tempC = cur.batteryTemperature?.celsius ?? null;
  const heating = cur.batteryTemperature?.heating ?? null;
  const lowBattery = tempC != null && tempC < COLD_BATTERY_C;
  const showHeatTip = lowBattery && heating !== true;
  const chargeState = cur.charging === 'charging' ? '充电中' : cur.charging === 'unplugged' ? '未插枪'
    : cur.charging === 'plugged' ? '已插枪' : '状态未知';

  // 立即预热：指令 160（ptcon/ptcoff），车端立即响应并按电池温度自动加热/停止。
  // 定时预热仍是独立的预约功能（指令 161），入口在下方「预约预热」。
  const preheatNowBlocked = command.reason('preheatNow');
  function togglePreheatNow() {
    if (preheatNowBlocked) return;
    const on = heating !== true;
    void command.ask({
      kind: 'preheatNow', title: on ? '一键电池预热' : '停止电池预热', icon: 'flame',
      description: on
        ? '立即开启电池预热 · 车辆按电池温度自动加热，达到适宜温度或约 20 分钟后自动停止'
        : '立即关闭电池预热',
      remote: { kind: 'preheatNow', on },
      apply: () => { if (m.simulated) m.setDebug(s => ({ ...s, preheating: on })); },
    });
  }

  // 预约预热摘要（独立于立即预热）：仅用于下方「预约预热」入口展示。
  const preheat = usePreheatSchedules();
  const activePlans = (preheat.schedules.data ?? []).filter(plan => plan.enabled);
  const reserveSummary = !preheat.permitted ? '当前账号未授权预约预热'
    : activePlans.length ? '已开启 ' + activePlans.length + ' 个定时预约 · 最近 ' + activePlans[0].start
      : '按固定时间自动预热 · 例如每天出发前';
  const reserveBlocked = !preheat.permitted;

  const navToVehicle = (spot: ChargingStation) => command.ask({
    kind: 'navigation', title: '发送导航到车机', icon: 'paperPlane',
    description: spot.name + ' · ' + spot.address,
    remote: { kind: 'navigation', destination: { name: spot.name, address: spot.address, lat: spot.point.lat, lon: spot.point.lon, poiId: spot.point.poiId } },
  });
  const navBlocked = command.reason('navigation');
  const refresh = () => window.location.reload();

  const renderStation = (spot: ChargingStation) => <li key={spot.id} className="a10-station charge-now-station">
    <div className="a10-station-info">
      <b>{spot.name}</b>
      <span className="charge-now-addr">{spot.address}</span>
      <span className="charge-now-meta">
        {spot.powerLevel && <em className="charge-now-power">{spot.powerLevel}</em>}
        {spot.brand && <em className="charge-now-brand">{spot.brand}</em>}
        {spot.rating && <em>★ {spot.rating}</em>}
        {spot.openTime && <em>{spot.openTime}</em>}
      </span>
    </div>
    <div className="a10-station-side">
      <em>{distanceText(spot.distanceM)}</em>
      <button type="button" className="a10-nav-btn" aria-label={'导航到车机 · ' + spot.name} disabled={!!navBlocked}
        onClick={() => navToVehicle(spot)}>发车机</button>
      <button type="button" className="a10-nav-btn a10-nav-phone" aria-label={'手机导航到 ' + spot.name}
        onClick={() => void openDrivingDirections(spot.point, spot.name, stations.appleMaps).catch(() => m.setToast('暂时无法打开地图'))}>导航</button>
    </div>
  </li>;

  return <SettingsPage title="我要充电" back="/home" parent="车辆" className="a10-page charge-now-page">
    <section className="a10-card charge-now-battery" aria-label="电池状态">
      <div className="a10-card-head"><h3>当前电池</h3><span className="a10-ribbon">{chargeState}</span></div>
      <div className="charge-now-stats">
        <div><span>剩余电量</span><b>{cur.soc == null ? '未上报' : num(cur.soc) + '%'}</b></div>
        <div><span>电池温度</span><b>{tempC == null ? '未上报' : num(tempC, 1) + '°C'}</b></div>
        <div><span>电池加热</span><b>{heating == null ? '未上报' : heating ? '加热中' : '未加热'}</b></div>
        <div><span>剩余续航</span><b>{cur.range == null ? '未上报' : num(cur.range) + ' km'}</b></div>
      </div>
      <button type="button" className="charge-now-preheat" disabled={!!preheatNowBlocked} onClick={togglePreheatNow}
        aria-description={preheatNowBlocked?.[0]}>
        <span className="charge-now-preheat-ic"><Icon name="flame" size={20} /></span>
        <span className="charge-now-preheat-text">
          <b>{heating === true ? '停止电池预热' : '一键电池预热'}</b>
          <small>{preheatNowBlocked ? preheatNowBlocked[0]
            : heating === true ? '正在预热 · 点击立即停止（达到适宜温度或约 20 分钟也会自动结束）'
              : '立即开启 · 无需等待预约，车辆按电池温度自动加热'}</small>
        </span>
        <Icon name="chevron" size={18} />
      </button>
      <ChildPageLink className="charge-now-preheat charge-now-schedule" to="/charging" aria-disabled={reserveBlocked || undefined}>
        <span className="charge-now-preheat-ic charge-now-schedule-ic"><Icon name="clock" size={20} /></span>
        <span className="charge-now-preheat-text">
          <b>预约预热</b>
          <small>{reserveSummary}</small>
        </span>
        <Icon name="chevron" size={18} />
      </ChildPageLink>
      {showHeatTip && <div className="charge-now-tip" role="status">
        <Icon name="thermometer" size={18} />
        <div>
          <b>电池温度偏低（{num(tempC, 1)}°C）</b>
          <p>低温会影响充电速度和功率。可点上方「一键电池预热」立即开始加热，或前往「预约预热」设置每天固定时间自动预热。</p>
          {heating === false && <p className="charge-now-tip-note">当前未加热。立即预热会马上把指令发给车辆，车辆按电池温度决定是否加热。</p>}
        </div>
      </div>}
      {heating === true && <div className="charge-now-tip charge-now-tip-ok" role="status">
        <Icon name="check" size={18} /><div><b>电池正在加热</b><p>达到适宜温度后充电效率更高。</p></div>
      </div>}
      <p className="a10-tiny">{cur.at ? '车况更新于 ' + stamp(cur.at) : '暂无车况时间'} · 温度来自电池最低单体信号 1182</p>
    </section>

    <section className="a10-card charge-now-stations" aria-label="附近充电站">
      <div className="a10-card-head">
        <h3>附近充电站</h3>
        <span className="a10-ribbon">{m.simulated ? '演示数据' : '5 km 内'}</span>
      </div>
      <div className="a10-btn-row">
        <ChildPageLink className="btn secondary a10-link-btn" to="/amap"><Icon name="map" size={17} />{stations.hasKey ? '高德 Key 已配置' : '配置高德 Key'}</ChildPageLink>
        <button type="button" className="btn secondary a10-link-btn" onClick={refresh} disabled={stations.loading}>
          <Icon name="refresh" size={17} />{stations.loading ? '查询中…' : '刷新站点'}
        </button>
      </div>
      {(() => {
        if (m.simulated) return <>
          <ul className="a10-station-list">{list.map(renderStation)}</ul>
          <p className="a10-tiny">演示数据。配置高德 Web 服务 Key 后自动查询车辆附近 5 km 的真实充电站。</p>
        </>;
        if (!permitted) return <p className="a10-hint">车辆定位未授权，无法查询附近充电站。<ChildPageLink className="link" to="/vehicle-access">查看车辆授权</ChildPageLink></p>;
        if (!point) return <p className="a10-hint">暂无车辆定位，请先刷新车况。</p>;
        if (!stations.hasKey) return <p className="a10-hint">尚未配置高德 Web 服务 Key。<ChildPageLink className="link" to="/amap">去配置高德 Key</ChildPageLink></p>;
        if (stations.loading) return <p className="a10-hint" role="status">正在查询附近充电站…</p>;
        if (stations.failed) return <p className="a10-hint">充电站查询失败，请稍后重试或检查高德 Key 配额。</p>;
        if (list.length === 0) return <p className="a10-hint">附近 5 公里内未找到充电站。</p>;
        return <>
          <ul className="a10-station-list">{list.map(renderStation)}</ul>
          <p className="a10-tiny">站点信息来自高德地图，按距离排序。功率等级由站名推断，营业时间/评分以高德数据为准；具体收费请以站点现场公示为准。</p>
        </>;
      })()}
    </section>
  </SettingsPage>;
}
